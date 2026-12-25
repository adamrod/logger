import { enterAnalysis, initAnalysis, renderAnalysis } from './analysis-screen.js';
import { initBodyWeight, renderBodyWeight, revealWeights } from './body-weight-screen.js';
import { enterClimbAnalysis, initClimbAnalysis, renderClimbAnalysis } from './climb-analysis-screen.js';
import { enterClimbCalendar, initClimbCalendar, renderClimbCalendar } from './climb-calendar-screen.js';
import { climbPlace, enterClimb, initClimb, renderClimb, revealClimbs } from './climb-screen.js';
import { enterClimbSession, initClimbSession, renderClimbSession } from './climb-session-screen.js';
import {
  competitionPlace, enterCompetition, hasLiveCompetition, initCompetition, renderCompetition, revealCompetition,
} from './competition-screen.js';
import { enterDayCalendar, initDayCalendar, renderDayCalendar } from './day-calendar-screen.js';
import { enterDay, initDay, renderDay } from './day-screen.js';
import { onChange } from './events.js';
import { forgetLoggedNames } from './exercises.js';
import { initGoals, renderGoals, revealGoals } from './goals-screen.js';
import { initKeepAwake } from './keep-awake.js';
import { currentExercise, initLog, logPlanned, renderLog, revealSets } from './log-screen.js';
import { enterPlan, initPlan, renderPlan, revealMarks, syncPlan } from './plan-screen.js';
import { initSettings, renderSettings } from './settings-screen.js';
import { initAutoSync } from './sync.js';
import { initSyncStatus, renderSyncStatus } from './sync-status.js';
import { trackPlace } from './undo.js';
import { initUndoButtons, renderUndoButtons } from './undo-buttons.js';

const RENDERERS = {
  plan: renderPlan,
  goals: renderGoals,
  log: renderLog,
  climb: renderClimb,
  'climb-session': renderClimbSession,
  'climb-calendar': renderClimbCalendar,
  'climb-analysis': renderClimbAnalysis,
  competition: renderCompetition,
  settings: renderSettings,
  'body-weight': renderBodyWeight,
  analysis: renderAnalysis,
  day: renderDay,
  calendar: renderDayCalendar,
};
const ENTER_HANDLERS = {
  plan: enterPlan,
  analysis: enterAnalysis,
  day: enterDay,
  calendar: enterDayCalendar,
  climb: enterClimb,
  'climb-session': enterClimbSession,
  'climb-calendar': enterClimbCalendar,
  'climb-analysis': enterClimbAnalysis,
  competition: enterCompetition,
};
const PARENT_TABS = {
  goals: 'plan',
  analysis: 'log',
  day: 'log',
  calendar: 'log',
  'climb-session': 'climb',
  'climb-calendar': 'climb',
  'climb-analysis': 'climb',
  competition: 'climb',
};
const REVEALERS = {
  plan: revealMarks, goals: revealGoals, log: revealSets, climb: revealClimbs, competition: revealCompetition, 'body-weight': revealWeights,
};

let current = null;
let enteredHash = null;

const homeScreen = () => (hasLiveCompetition() ? 'competition' : 'log');

function route() {
  const [name, param] = location.hash.slice(1).split('/');
  const next = name in RENDERERS ? name : homeScreen();
  const isEntering = next !== current || location.hash !== enteredHash;
  current = next;
  enteredHash = location.hash;
  const currentTab = PARENT_TABS[current] ?? current;
  document.querySelectorAll('.screen').forEach((screen) => {
    screen.hidden = screen.id !== `screen-${current}`;
  });
  document.querySelectorAll('.tab-bar a').forEach((tab) => {
    if (tab.hash === `#${currentTab}`) tab.setAttribute('aria-current', 'page');
    else tab.removeAttribute('aria-current');
  });
  if (isEntering) ENTER_HANDLERS[current]?.(param);
  render();
}

function render() {
  RENDERERS[current]();
  renderSyncStatus();
  renderUndoButtons();
}

async function showReplayed(step) {
  goTo(step.place.screen);
  const reveal = REVEALERS[current];
  if (reveal) await reveal(step);
  else step.apply();
}

function goTo(screen) {
  if (screen === current) return;
  history.pushState(null, '', `#${screen}`);
  route();
}

function showPlanned(planned) {
  goTo('log');
  logPlanned(planned);
}

function letIosShowPressedButtons() {}

function snapPageBackAfterKeyboard() {
  window.scrollTo(0, 0);
}

forgetLoggedNames();
initLog();
initClimb();
initClimbSession();
initClimbCalendar();
initClimbAnalysis();
initCompetition();
initBodyWeight();
initAnalysis();
initDay();
initDayCalendar();
initPlan(showPlanned);
initGoals();
initSettings();
initSyncStatus();
initUndoButtons(showReplayed);
trackPlace(() => ({ screen: current, exercise: currentExercise(), ...climbPlace(), ...competitionPlace() }));
onChange(render);
window.addEventListener('hashchange', route);
window.addEventListener('resize', render);
document.addEventListener('focusout', snapPageBackAfterKeyboard);
document.addEventListener('touchstart', letIosShowPressedButtons, { passive: true });
route();

initAutoSync();
syncPlan();
initKeepAwake();
