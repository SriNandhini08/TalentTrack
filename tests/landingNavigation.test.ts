import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import test from 'node:test';
import { MemoryRouter } from 'react-router-dom';
import Landing from '../src/pages/Landing';
import { getLogoTarget } from '../src/lib/logoNavigation';

test('Start Assessment links to student sign-in and the anonymized report is available', () => {
  const markup = renderToStaticMarkup(
    createElement(MemoryRouter, null, createElement(Landing)),
  );

  assert.match(
    markup,
    /<a\b[^>]*href="\/login\/student"[^>]*>[\s\S]*?Start Assessment[\s\S]*?<\/a>/,
  );
  assert.match(markup, /Discover your strengths, interests and career possibilities\./);
  assert.match(markup, /href="\/assets\/reports\/TalentTrack_Career_Report_Sample\.pdf"/);
  assert.match(markup, /download="TalentTrack_Career_Report_Sample\.pdf"/);
  assert.match(markup, /Anonymized Sample/);
});


test('the logo returns to landing except while a student is taking an assessment', () => {
  assert.equal(getLogoTarget('/instructions', 'student'), '/');
  assert.equal(getLogoTarget('/login/student', null), '/');
  assert.equal(getLogoTarget('/admin-dashboard', 'admin'), '/');
  assert.equal(getLogoTarget('/assessment/interest', 'student'), '/assessment/interest');
  assert.equal(getLogoTarget('/personality/welcome', 'student'), '/personality/welcome');
});
