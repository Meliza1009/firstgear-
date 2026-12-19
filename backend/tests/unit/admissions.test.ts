import { describe, expect, it } from 'vitest';
import { enquiry, enrol, upload, signature } from '../../src/modules/admissions/schemas.js';
import { maxFileSize, validateFile } from '../../src/modules/admissions/files.js';
import { courseChoices } from '../../src/modules/admissions/enrolments.js';
import { checkAccess } from '../../src/modules/admissions/service.js';

describe('Admissions inputs', () => {
  it('accepts exactly one of the new learner or an existing learner ID', () => {
    const common = { source: 'walk_in', vehicleType: 'car', hasLearnerLicence: false, wantsTrial: true };
    const learner = { fullName: 'Test Learner', phone: '0000000000' };
    expect(enquiry.safeParse(common).success).toBe(false);
    expect(enquiry.safeParse({ ...common, learnerId: 2, learner }).success).toBe(false);
    expect(enquiry.safeParse({ ...common, learnerId: 2 }).success).toBe(true);
    expect(enquiry.safeParse({ ...common, learner }).success).toBe(true);
  });

  it('takes fixed course details from the school and allows choices only on Refresher', () => {
    const course = {
      name: 'Car Learner', price_paise: 750000, vehicle_type: 'car', lesson_minutes: 45,
      includes_pickup: true, priced_per_lesson: false, lessons_included: 20,
    } as const;
    const refresher = {
      name: 'Refresher', price_paise: 70000, lesson_minutes: 60, includes_pickup: false, priced_per_lesson: true,
    } as const;
    const regular = enrol.parse({
      courseId: 1, learnerEmail: 'Learner@example.test', wantsPickup: false, wantsWomanInstructor: false,
    });
    expect(regular.learnerEmail).toBe('learner@example.test');
    expect(courseChoices(course, regular)).toEqual({ vehicle: 'car', lessons: 20 });
    const custom = enrol.parse({ ...regular, lessonsPurchased: 3, vehicleType: 'scooter' });
    expect(courseChoices(refresher, custom)).toEqual({ vehicle: 'scooter', lessons: 3 });
    expect(() => courseChoices(course, custom)).toThrow();
    expect(() => courseChoices(refresher, regular)).toThrow();
    expect(() => courseChoices(refresher, { ...custom, wantsPickup: true, pickupAddress: 'A' })).toThrow();
    expect(enrol.safeParse({ ...custom, governmentFees: [{ description: 'Fee', amountPaise: 1.5 }] }).success)
      .toBe(false);
  });

  it('rejects cross-learner access and does not grant parents access to documents', () => {
    const actor = { id: 4, role: 'learner', email: '', fullName: '', learnerId: 3, instructorId: null } as const;
    expect(() => checkAccess(actor, 3)).not.toThrow();
    expect(() => checkAccess(actor, 4)).toThrow(expect.objectContaining({ status: 403 }));
    expect(() => checkAccess({ ...actor, role: 'parent' }, 3)).toThrow(expect.objectContaining({ status: 403 }));
  });

  it('checks the media type against file bytes and accepts exactly 2 MB', () => {
    const bytes = Buffer.alloc(maxFileSize + 1);
    bytes.write('%PDF-1.4');
    expect(() => validateFile('application/pdf', bytes.subarray(0, maxFileSize))).not.toThrow();
    expect(() => validateFile('application/pdf', bytes)).toThrow(expect.objectContaining({ status: 413 }));
    expect(() => validateFile('image/png', bytes.subarray(0, 8))).toThrow(expect.objectContaining({ code: 'FILE_TYPE' }));
    expect(() => validateFile('image/jpeg', Buffer.from('ffd8ffdb', 'hex'))).not.toThrow();
    expect(upload.safeParse({ filename: '../proof.pdf', kind: 'id_proof' }).success).toBe(false);
    expect(upload.safeParse({ filename: 'proof.png', kind: 'signature' }).success).toBe(false);
  });

  it('accepts PNG base64 and a canvas data URL without accepting invalid base64', () => {
    const png = Buffer.from('89504e470d0a1a0a', 'hex');
    for (const prefix of ['', 'data:image/png;base64,']) {
      const { signaturePng } = signature.parse({ signaturePng: prefix + png.toString('base64') });
      expect(signaturePng).toEqual(png);
      expect(() => validateFile('image/png', signaturePng)).not.toThrow();
    }
    expect(signature.safeParse({ signaturePng: '!!' }).success).toBe(false);
  });
});
