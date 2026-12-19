import type { PoolClient } from 'pg';

// Original practice examples for the school demo, not official test questions.
// The quiz API uses zero-based option indices.
type Question =
  | [prompt: string, options: [string, string, string], correct: 0 | 1 | 2]
  | [prompt: string, options: [string, string, string, string], correct: 0 | 1 | 2 | 3];

const roadSigns: Question[] = [
  ['Which shape identifies a STOP sign even if its lettering is hard to read?',
    ['A circle', 'An octagon', 'A square'], 1],
  ['A triangle with a red border points downwards at a junction. What does it mean?',
    ['Give way', 'School ahead', 'Road narrows'], 0],
  ['A red disc with a white horizontal bar faces you at a side street. What does it mean?',
    ['No parking', 'Stop before turning', 'No entry from this direction'], 2],
  ['A sign shows a right-turn arrow crossed by a red slash. Which movement is prohibited?',
    ['Going straight', 'Turning right', 'Turning left'], 1],
  ['What does a blue circular sign with a single white arrow pointing straight up require?',
    ['Continue straight ahead', 'Take the next exit', 'Use either side of the island'], 0],
  ['A blue circular sign at a traffic island has an arrow pointing down and left. Where should you pass?',
    ['On either side', 'To the right of the island', 'To the left of the island'], 2],
  ['A sign shows a horn crossed out in red near a hospital. What restriction applies?',
    ['No overtaking', 'No honking', 'No parking'], 1],
  ['A red-bordered circular sign displays 40. What does the number specify?',
    ['Maximum speed in km/h', 'Distance to the next town in km', 'Minimum speed in km/h'], 0],
  ['Which sign warns that children may cross near a school?',
    ['A blue square marked P', 'A red disc with a white bar', 'A warning triangle showing children'], 2],
  ['A blue circle has a red border and a red X across it. What does it prohibit?',
    ['Stopping or standing', 'Using a horn', 'Taking a U-turn'], 0],
  ['A warning sign shows a car with winding skid marks. What should you expect?',
    ['A series of turns', 'A slippery road', 'A steep climb'], 1],
  ['A triangular sign shows a person working with a shovel. What is ahead?',
    ['A playground', 'A bus stop', 'Road works'], 2],
  ['Which road marking shows where pedestrians can cross?',
    ['Zebra stripes', 'A broken centre line', 'A yellow box'], 0],
  ['What does a red slash across a U-shaped turning arrow prohibit?',
    ['Changing lanes', 'Turning left', 'Making a U-turn'], 2],
  ['A solid transverse line is painted just before a traffic signal. What does it mark?',
    ['The beginning of a cycle lane', 'Where vehicles must stop for a red light', 'The end of a speed limit'], 1],
  ['What does a ONE WAY sign indicate?',
    ['Two-way traffic', 'No vehicles', 'Pedestrian path', 'Traffic moves in one direction'], 3],
  ['What does a NO PARKING sign prohibit?',
    ['Passing through', 'Parking a vehicle', 'Turning left', 'Walking'], 1],
  ['What does a NARROW BRIDGE sign warn of?',
    ['Bridge with limited width', 'Parking on bridge', 'Bridge closed', 'No pedestrians'], 0],
  ['What does a RIGHT HAND CURVE warning show?',
    ['Left turn required', 'Roundabout', 'Bend to the right', 'No right turn'], 2],
  ['What does a LEFT HAND CURVE warning show?',
    ['No left turn', 'Bend to the left', 'One-way road', 'Parking area'], 1],
  ['What does a CROSS ROAD warning show?',
    ['Road closed', 'Road narrows', 'Rail crossing', 'Intersection ahead'], 3],
  ['What does a ROUNDABOUT warning indicate?',
    ['Roundabout ahead', 'No turning', 'Fuel station', 'One-way bridge'], 0],
  ['What does a GUARDED RAILWAY CROSSING warning indicate?',
    ['Rail crossing with a gate ahead', 'Bus stop', 'Bridge ahead', 'No entry'], 0],
  ['What does a HOSPITAL information sign point to?',
    ['Police station', 'Service centre', 'School', 'Hospital'], 3],
];

const trafficRules: Question[] = [
  ['You are driving on an ordinary two-way road in Pune. Which side should you normally keep to?',
    ['The right', 'The centre', 'The left'], 2],
  ['The signal turns green, but a queue blocks the far side of a yellow box junction. What should you do?',
    ['Wait outside until there is room to clear it', 'Move halfway across', 'Follow the next car into the box'], 0],
  ['You are leaving a driveway. A scooter is approaching on the main road. Who should give way?',
    ['The scooter rider', 'You, as the driver joining the road', 'The driver of the smaller vehicle'], 1],
  ['At a STOP sign the road looks empty. What should you do?',
    ['Drive through at walking speed', 'Slow down only if another vehicle appears', 'Stop fully and check before proceeding'], 2],
  ['You need to change lanes. How can you check for a motorcycle hidden from your mirrors?',
    ['Listen for an engine', 'Check your blind spot before moving over', 'Look only at the centre mirror'], 1],
  ['Rain begins to fall heavily. How should you adjust the gap behind the vehicle ahead?',
    ['Leave a larger gap', 'Move closer to see its tail lights', 'Keep the smallest gap possible'], 0],
  ['A pedestrian is halfway across a zebra crossing in your path. What should you do?',
    ['Pass in front of them', 'Stop and let them cross', 'Sound the horn so they turn back'], 1],
  ['A passenger in your car wants to open a door beside traffic. What should they check first?',
    ['Whether the radio is off', 'Only the space in front of the car', 'Whether a cyclist or another road user is approaching'], 2],
  ['You miss a turn on a busy road. What should you do?',
    ['Continue to the next safe, permitted turn', 'Reverse to the junction', 'Stop in the traffic lane to check the map'], 0],
  ['An ambulance with its siren on approaches from behind. How can you help?',
    ['Follow closely behind it', 'Make room for it to pass safely', 'Speed up to stay ahead of it'], 1],
  ['You approach a bend and cannot see oncoming traffic. When should you overtake?',
    ['Once you have sounded the horn', 'As soon as the vehicle ahead slows', 'Only when the road is visible, clear and overtaking is allowed'], 2],
  ['Before starting a scooter ride, how should you secure your helmet?',
    ['Fasten the chin strap snugly', 'Leave the strap loose for comfort', 'Fasten it only on long rides'], 0],
  ['A traffic officer directs you to stop while the light is green. What should you do?',
    ['Follow the vehicle in front', 'Continue through the green light', 'Stop as directed by the officer'], 2],
  ['On a clear road, may you cross two solid centre lines just to pass a slow vehicle?',
    ['Yes, after signalling', 'No, stay on your side of the lines', 'Yes, if the driver ahead waves you past'], 1],
  ['Which action is appropriate before reversing out of a parking space?',
    ['Check all around, including behind the car', 'Watch only the front wheels', 'Rely on the reversing sound alone'], 0],
  ['What do broken lane lines mark?',
    ['Footpaths', 'Rail tracks', 'Traffic lanes', 'Parking fees'], 2],
];

export async function seedQuiz(client: PoolClient): Promise<void> {
  for (const [topic, questions] of [['road_signs', roadSigns], ['traffic_rules', trafficRules]] as const) {
    for (const [question, options, correct] of questions) {
      await client.query(
        'INSERT INTO quiz_questions (topic, question, options, correct_option) VALUES ($1, $2, $3::jsonb, $4)',
        [topic, question, JSON.stringify(options), correct],
      );
    }
  }
}
