"""Run against the CI Firefox WebDriver, built frontend and seeded API."""
import json
import os
from pathlib import Path
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def command(method, path, data=None):
    body = json.dumps(data).encode() if data is not None else None
    req = Request("http://127.0.0.1:4444" + path, data=body, method=method,
                  headers={"Content-Type": "application/json"})
    try:
        with urlopen(req, timeout=60) as response:
            return json.load(response)["value"]
    except HTTPError as error:
        raise RuntimeError(json.load(error)["value"]["message"]) from error


session = command("POST", "/session", {"capabilities": {"alwaysMatch": {
    "browserName": "firefox", "moz:firefoxOptions": {"args": ["-headless"]}, "webSocketUrl": True
}}})
base = "/session/" + session["sessionId"]
origin = os.environ["FRONTEND_URL"]


def js(script):
    return command("POST", base + "/execute/sync", {"script": script, "args": []})


def wait_for(condition):
    for _ in range(120):
        if js("return " + condition):
            return
        time.sleep(0.25)
    raise AssertionError("Browser did not reach " + condition)


def element(selector):
    result = command("POST", base + "/element", {"using": "css selector", "value": selector})
    return base + "/element/" + result["element-6066-11e4-a52e-4f735466cecf"]


def check_mobile_width():
    # Firefox can clamp the outer window to 500px. BiDi resizes the page itself.
    if js("return window.innerWidth !== 360 || window.innerHeight !== 800"):
        subprocess.run([
            "node", Path(__file__).with_name("mobile-viewport.mjs"),
            session["capabilities"]["webSocketUrl"], command("GET", base + "/window"),
        ], check=True, timeout=15)
    wait_for("window.innerWidth === 360 && document.documentElement.scrollWidth <= 360")


def check_role_routes(home):
    for route in ["/office", "/owner", "/learner", "/parent", "/instructor"]:
        if route == home or (home == "/owner" and route == "/office"):
            continue
        command("POST", base + "/url", {"url": origin + route})
        wait_for(f"location.pathname === {json.dumps(home)}")


try:
    command("POST", base + "/url", {"url": origin + "/office/learners"})
    wait_for("location.pathname === '/login' && document.querySelector('input[name=email]') !== null")
    for field, value in [("email", "office@firstgear.demo"), ("password", os.environ["DEMO_PASSWORD"])]:
        command("POST", element(f"input[name={field}]") + "/value", {"text": value})
    command("POST", element("button[type=submit]") + "/click", {})
    wait_for("location.pathname.startsWith('/office')")
    command("POST", base + "/url", {"url": origin + "/office/learners"})
    selector = 'a[href^="/office/learners/"]'
    wait_for(f"document.querySelector({json.dumps(selector)}) !== null")
    command("POST", element(selector) + "/click", {})
    wait_for("location.pathname.match(/^\\/office\\/learners\\/\\d+$/) !== null && document.body.innerText.includes('FG-')")
    print("Passed office login, learner list and learner profile in Firefox.")
    check_role_routes("/office")
    for role, home, marker in [
        ("owner", "/owner", "Billed income"),
        ("parent", "/parent", "FG-"),
        ("instructor1", "/instructor", "My day"),
        ("learner", "/learner", "Your course"),
    ]:
        js("localStorage.clear()")
        command("POST", base + "/url", {"url": origin + home})
        wait_for("location.pathname === '/login' && document.querySelector('input[name=email]') !== null")
        for field, value in [("email", role + "@firstgear.demo"), ("password", os.environ["DEMO_PASSWORD"])]:
            command("POST", element(f"input[name={field}]") + "/value", {"text": value})
        command("POST", element("button[type=submit]") + "/click", {})
        wait_for(f"location.pathname === {json.dumps(home)} && document.body.innerText.includes({json.dumps(marker)})")
        if home in ["/parent", "/learner", "/instructor"]:
            check_mobile_width()
        check_role_routes(home)
        print("Passed", role, "dashboard and role redirects")

    command("POST", base + "/url", {"url": origin + "/owner"})
    wait_for("location.pathname === '/learner'")
    command("POST", base + "/url", {"url": origin + "/learner/practice"})
    wait_for("document.body.innerText.includes('Start test')")
    js("Array.from(document.querySelectorAll('button')).find(b => b.textContent.trim() === 'Start test').click()")
    for number in range(1, 11):
        wait_for(f"document.body.innerText.includes('Question {number} of 10')")
        js("document.querySelector('input[type=radio]').scrollIntoView({block:'center',behavior:'instant'})")
        command("POST", element('input[type=radio]') + "/click", {})
        js("document.querySelector('form button[type=submit]').scrollIntoView({block:'center',behavior:'instant'})")
        command("POST", element('form button[type=submit]') + "/click", {})
    wait_for("document.body.innerText.includes('Take another test')")
    print("Passed learner role restriction and ten-question quiz submission.")
finally:
    command("DELETE", base)
