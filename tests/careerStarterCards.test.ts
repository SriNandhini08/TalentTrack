import assert from 'node:assert/strict';
import test from 'node:test';
import { CAREER_PROFILES } from '../src/lib/careerProfiles';
import {
  CAREER_STARTER_CARDS,
  getBeginnerLearningSteps,
  getCareerStarterCardByCareerId,
  getCareerStarterCardForCareer,
  splitCareerStarterList,
} from '../src/lib/careerStarterCards';

test('all 60 workbook careers map to profiles by stable source number and career ID', () => {
  assert.equal(CAREER_STARTER_CARDS.length, 60);
  assert.equal(new Set(CAREER_STARTER_CARDS.map(card => card.sourceNumber)).size, 60);
  assert.equal(new Set(CAREER_STARTER_CARDS.map(card => card.cluster)).size, 8);

  for (const profile of CAREER_PROFILES) {
    const card = getCareerStarterCardByCareerId(profile.id);
    assert.ok(card, `missing starter card for ${profile.id}`);
    assert.equal(card.sourceNumber, profile.sourceNumber);
    for (const content of [
      card.career,
      card.streamRoute,
      card.whatIsThisCareer,
      card.firstStep,
      card.beginnerLearningPath,
      card.freeTools,
      card.suggestedUgColleges,
      card.pgUniversitiesAbroad,
    ]) {
      assert.ok(content.trim(), `missing required content for source career ${card.sourceNumber}`);
    }
    assert.equal(getCareerStarterCardForCareer({
      id: profile.id,
      sourceNumber: profile.sourceNumber,
    }), card);
  }
});

test('starter cards preserve content from different workbook clusters', () => {
  const doctor = CAREER_STARTER_CARDS.find(card => card.sourceNumber === 1);
  const analyst = CAREER_STARTER_CARDS.find(card => card.sourceNumber === 12);
  const chef = CAREER_STARTER_CARDS.find(card => card.sourceNumber === 58);

  assert.equal(doctor?.career, 'Doctor (MBBS)');
  assert.match(doctor?.whatIsThisCareer ?? '', /finds out what illness a person has/);
  assert.match(doctor?.firstStep ?? '', /family doctor/);
  assert.equal(analyst?.career, 'Data Analyst');
  assert.match(analyst?.streamRoute ?? '', /Commerce with Maths/);
  assert.match(analyst?.freeTools ?? '', /Tableau Public/);
  assert.equal(chef?.career, 'Chef / Culinary Professional');
  assert.match(chef?.suggestedUgColleges ?? '', /IHM Mumbai \/ Delhi \/ Chennai/);
  assert.match(chef?.pgUniversitiesAbroad ?? '', /Le Cordon Bleu/);
});

test('career content helpers keep learning order and preserve list entries', () => {
  assert.deepEqual(getBeginnerLearningSteps('1) First. 2) Second. 3) Third.'), [
    'First.',
    'Second.',
    'Third.',
  ]);
  assert.deepEqual(splitCareerStarterList('• College – City, State\n• Another College – City, State'), [
    'College – City, State',
    'Another College – City, State',
  ]);
});

test('career content lookup rejects unknown IDs and mismatched recommendation identities', () => {
  assert.equal(getCareerStarterCardByCareerId('unknown-career'), undefined);
  assert.equal(getCareerStarterCardForCareer({
    id: CAREER_PROFILES[0].id,
    sourceNumber: CAREER_PROFILES[1].sourceNumber,
  }), undefined);
});
