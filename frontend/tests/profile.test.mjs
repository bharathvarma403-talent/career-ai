import {test} from 'node:test'
import assert from 'node:assert/strict'
import {profilePayload, profileForm} from '../src/lib/profile.ts'

test('profile form sends structured work experience and roundtrips all visible fields', () => {
  const form = {full_name:'Test Candidate', target_role:'Software Engineer', experience_level:'Senior',
    education_degree:'BSc', education_field:'Computer Science', technical_skills:['Python'], soft_skills:[], work_experience:'Built APIs'}
  const payload = profilePayload(form)
  assert.deepEqual(payload.work_experience, [{description:'Built APIs',experience_level:'Senior'}])
  assert.deepEqual(profileForm(payload), form)
})
