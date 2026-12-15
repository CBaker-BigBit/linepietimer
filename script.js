const racks = ['A', 'B', 'C', 'D', 'E', 'F'];
const slots = Array.from({ length: 10 }, (_, index) => index + 1);
const pizzaTypes = ['PEPPERONI', 'CHEESE', 'P.I.G.', 'FEATURE', 'DAY SLICE 1', 'DAY SLICE 2'];

const rackView = document.getElementById('rack-view');
const slotView = document.getElementById('slot-view');
const rackGrid = document.getElementById('rack-grid');
const slotGrid = document.getElementById('slot-grid');
const rackTitle = document.getElementById('rack-title');
const backButton = document.getElementById('back-button');

const timerState = {};
let audioContext = null;
let globalAlarmIntervalId = null;

function ensureAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;

  if (!AudioContextClass) {
    return null;
  }

  if (!audioContext) {
    audioContext = new AudioContextClass();
  }

  return audioContext;
}

const chimeScale = [523.25, 587.33, 659.25, 783.99, 880.0, 987.77, 1046.5];

function playChimeNote(context, frequency, startTime, velocity) {
  const fundamental = context.createOscillator();
  const overtone = context.createOscillator();
  const gain = context.createGain();
  const overtoneGain = context.createGain();
  const filter = context.createBiquadFilter();

  filter.type = 'lowpass';
  filter.frequency.value = 6000;

  fundamental.type = 'sine';
  fundamental.frequency.setValueAtTime(frequency, startTime);

  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(frequency * 2.76, startTime);

  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.linearRampToValueAtTime(velocity, startTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + 1.8);

  overtoneGain.gain.setValueAtTime(0.0001, startTime);
  overtoneGain.gain.linearRampToValueAtTime(velocity * 0.25, startTime + 0.01);
  overtoneGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 1.2);

  fundamental.connect(gain);
  overtone.connect(overtoneGain);
  gain.connect(filter);
  overtoneGain.connect(filter);
  filter.connect(context.destination);

  fundamental.start(startTime);
  overtone.start(startTime);
  fundamental.stop(startTime + 1.8);
  overtone.stop(startTime + 1.2);
}

function playAlarmBeep(context, frequency, startTime, duration) {   const oscillator = context.createOscillator();   const gain = context.createGain();    oscillator.type = 'square';   oscillator.frequency.setValueAtTime(frequency, startTime);    gain.gain.setValueAtTime(0.0001, startTime);   gain.gain.linearRampToValueAtTime(0.28, startTime + 0.015);   gain.gain.setValueAtTime(0.28, startTime + duration - 0.035);   gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);    oscillator.connect(gain);   gain.connect(context.destination);   oscillator.start(startTime);   oscillator.stop(startTime + duration); }  async function playAlarm() {
  const context = ensureAudioContext();    if (!context) {     return;   }    if (context.state === 'suspended') {     await context.resume();   }    const pattern = [880, 880, 880, 660, 660, 660];   let cursor = context.currentTime + 0.02;    pattern.forEach((frequency) => {     playAlarmBeep(context, frequency, cursor, 0.22);     cursor += 0.32;   });    return;

  if (!context) {
    return;
  }

  if (context.state === 'suspended') {
    await context.resume();
  }

  const noteCount = 4 + Math.floor(Math.random() * 2);
  let cursor = context.currentTime + 0.02;

  for (let index = 0; index < noteCount; index += 1) {
    const frequency = chimeScale[Math.floor(Math.random() * chimeScale.length)];
    playChimeNote(context, frequency, cursor, 0.5 + Math.random() * 0.2);
    cursor += 0.12 + Math.random() * 0.1;
  }
}

function startGlobalAlarm() {
  if (globalAlarmIntervalId) {
    return;
  }

  playAlarm();
  globalAlarmIntervalId = setInterval(() => {
    playAlarm();
  }, 2800);
}

function stopGlobalAlarm() {
  if (globalAlarmIntervalId) {
    clearInterval(globalAlarmIntervalId);
    globalAlarmIntervalId = null;
  }
}

function getSlotKey(rack, slot) {
  return `${rack}-${slot}`;
}

function getTimerState(rack, slot) {
  const key = getSlotKey(rack, slot);

  if (!timerState[key]) {
    timerState[key] = {
      remainingMs: 0,
      running: false,
      baseRemainingMs: 0,
      startTimestamp: null,
      intervalId: null,
      expired: false,
      pizzaType: null,
    };
  }

  return timerState[key];
}

function hasAnyExpiredTimer() {
  return Object.values(timerState).some((state) => state.expired);
}

function formatTime(ms) {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function updateRackAlertState() {
  racks.forEach((rackId) => {
    const rackButton = Array.from(document.querySelectorAll('.rack-card')).find((button) => button.textContent.trim() === `RACK ${rackId}`);
    const rackHasExpiredSlot = slots.some((slotNumber) => getTimerState(rackId, slotNumber).expired);

    if (rackButton) {
      rackButton.classList.toggle('rack-expired', rackHasExpiredSlot);
    }
  });

  document.body.classList.toggle('alarm-active', hasAnyExpiredTimer());

  if (!hasAnyExpiredTimer()) {
    stopGlobalAlarm();
  }
}

function updateSlotDisplay(rack, slot) {
  const state = getTimerState(rack, slot);
  const display = document.querySelector(`[data-slot-display="${rack}-${slot}"]`);
  const card = document.querySelector(`[data-slot-card="${rack}-${slot}"]`);

  if (display) {
    display.textContent = formatTime(state.remainingMs);
  }

  if (card) {
    card.classList.toggle('expired', Boolean(state.expired));
  }

  updateRackAlertState();
}

function stopInterval(state) {
  if (state.intervalId) {
    clearInterval(state.intervalId);
    state.intervalId = null;
  }
}

function startTimer(rack, slot) {
  ensureAudioContext();

  const state = getTimerState(rack, slot);

  if (state.running) return;

  if (state.remainingMs <= 0) {
    state.remainingMs = 0;
  }

  state.expired = false;
  state.running = true;
  state.baseRemainingMs = state.remainingMs;
  state.startTimestamp = Date.now();

  state.intervalId = setInterval(() => {
    const elapsed = Date.now() - state.startTimestamp;
    state.remainingMs = Math.max(0, state.baseRemainingMs - elapsed);

    if (state.remainingMs <= 0) {
      stopInterval(state);
      state.running = false;
      state.expired = true;
      state.remainingMs = 0;
      state.baseRemainingMs = 0;
      state.startTimestamp = null;
      startGlobalAlarm();
    }

    updateSlotDisplay(rack, slot);
  }, 250);
}

function pauseTimer(rack, slot) {
  const state = getTimerState(rack, slot);

  if (!state.running) return;

  const elapsed = Date.now() - state.startTimestamp;
  stopInterval(state);
  state.running = false;
  state.expired = false;
  state.remainingMs = Math.max(0, state.baseRemainingMs - elapsed);
  state.baseRemainingMs = state.remainingMs;
  updateSlotDisplay(rack, slot);
}

function stopTimer(rack, slot) {
  const state = getTimerState(rack, slot);

  stopInterval(state);
  state.running = false;
  state.expired = false;
  state.remainingMs = 0;
  state.baseRemainingMs = 0;
  state.startTimestamp = null;
  state.pizzaType = null;
  updateSlotIdentity(rack, slot);
  updateSlotDisplay(rack, slot);
}

function selectPizza(rack, slot, pizzaName) {
  const state = getTimerState(rack, slot);
  state.pizzaType = pizzaName;
  updateSlotIdentity(rack, slot);
}

function clearPizza(rack, slot) {
  const state = getTimerState(rack, slot);
  state.pizzaType = null;
  updateSlotIdentity(rack, slot);
}

function updateSlotIdentity(rack, slot) {
  const state = getTimerState(rack, slot);
  const key = getSlotKey(rack, slot);
  const hasPizza = Boolean(state.pizzaType);
  const pizzaNameEl = document.querySelector(`[data-pizza-name="${key}"]`);
  const pizzaTabsEl = document.querySelector(`[data-pizza-tabs="${key}"]`);
  const pizzaBackEl = document.querySelector(`[data-pizza-back="${key}"]`);

  if (pizzaNameEl) {
    pizzaNameEl.textContent = state.pizzaType || '';
    pizzaNameEl.classList.toggle('visible', hasPizza);
  }

  if (pizzaTabsEl) {
    pizzaTabsEl.classList.toggle('hidden', hasPizza);
  }

  if (pizzaBackEl) {
    pizzaBackEl.classList.toggle('visible', hasPizza);
  }
}

function setThreeHours(rack, slot) {
  const state = getTimerState(rack, slot);
  stopInterval(state);
  state.running = false;
  state.expired = false;
  state.remainingMs = 3 * 60 * 60 * 1000;
  state.baseRemainingMs = state.remainingMs;
  state.startTimestamp = null;
  updateSlotDisplay(rack, slot);
}

function adjustTimeBySeconds(rack, slot, deltaSeconds) {
  const state = getTimerState(rack, slot);
  stopInterval(state);
  state.running = false;
  state.expired = false;
  state.remainingMs = Math.max(0, state.remainingMs + deltaSeconds * 1000);
  state.baseRemainingMs = state.remainingMs;
  state.startTimestamp = null;
  updateSlotDisplay(rack, slot);
}

function renderRackSelection() {
  rackGrid.innerHTML = '';

  racks.forEach((rack) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rack-card';
    button.textContent = `RACK ${rack}`;
    button.addEventListener('click', () => {
      showRackSlots(rack);
    });

    rackGrid.appendChild(button);
  });

  updateRackAlertState();
}

function showRackHome() {
  rackView.classList.add('active');
  slotView.classList.remove('active');
}

function showRackSlots(rack) {
  rackTitle.textContent = `RACK ${rack}`;
  rackView.classList.remove('active');
  slotView.classList.add('active');

  slotGrid.innerHTML = '';

  slots.forEach((slot) => {
    const state = getTimerState(rack, slot);
    const card = document.createElement('div');
    card.className = 'slot-card';
    card.dataset.slotCard = getSlotKey(rack, slot);
    card.classList.toggle('expired', Boolean(state.expired));

    const identityRow = document.createElement('div');
    identityRow.className = 'slot-identity-row';

    const slotLabel = document.createElement('div');
    slotLabel.className = 'slot-label';
    slotLabel.textContent = `SLOT ${slot}`;

    const pizzaName = document.createElement('div');
    pizzaName.className = 'pizza-name';
    pizzaName.dataset.pizzaName = getSlotKey(rack, slot);

    const pizzaBackButton = document.createElement('button');
    pizzaBackButton.type = 'button';
    pizzaBackButton.className = 'pizza-back-button';
    pizzaBackButton.dataset.pizzaBack = getSlotKey(rack, slot);
    pizzaBackButton.textContent = '\u2190 BACK';
    pizzaBackButton.addEventListener('click', () => clearPizza(rack, slot));

    identityRow.appendChild(slotLabel);
    identityRow.appendChild(pizzaName);
    identityRow.appendChild(pizzaBackButton);

    const pizzaTabs = document.createElement('div');
    pizzaTabs.className = 'pizza-tabs';
    pizzaTabs.dataset.pizzaTabs = getSlotKey(rack, slot);

    pizzaTypes.forEach((pizza) => {
      const tabButton = document.createElement('button');
      tabButton.type = 'button';
      tabButton.className = 'pizza-tab-button';
      tabButton.textContent = pizza;
      tabButton.addEventListener('click', () => selectPizza(rack, slot, pizza));
      pizzaTabs.appendChild(tabButton);
    });

    const display = document.createElement('div');
    display.className = 'timer-display';
    display.dataset.slotDisplay = getSlotKey(rack, slot);
    display.textContent = formatTime(state.remainingMs);

    const controls = document.createElement('div');
    controls.className = 'slot-controls';

    const startButton = document.createElement('button');
    startButton.type = 'button';
    startButton.className = 'slot-button start-button';
    startButton.textContent = 'START';
    startButton.addEventListener('click', () => startTimer(rack, slot));

    const pauseButton = document.createElement('button');
    pauseButton.type = 'button';
    pauseButton.className = 'slot-button pause-button';
    pauseButton.textContent = 'PAUSE';
    pauseButton.addEventListener('click', () => pauseTimer(rack, slot));

    const stopButton = document.createElement('button');
    stopButton.type = 'button';
    stopButton.className = 'slot-button stop-button';
    stopButton.textContent = 'STOP';
    stopButton.addEventListener('click', () => stopTimer(rack, slot));

    const quickRow = document.createElement('div');
    quickRow.className = 'quick-set-row';

    const setThreeButton = document.createElement('button');
    setThreeButton.type = 'button';
    setThreeButton.className = 'set-three-button';
    setThreeButton.textContent = 'SET FOR 3 HOURS';
    setThreeButton.addEventListener('click', () => setThreeHours(rack, slot));

    const addMinuteButton = document.createElement('button');
    addMinuteButton.type = 'button';
    addMinuteButton.className = 'small-adjust-button';
    addMinuteButton.textContent = '+1 MIN';
    addMinuteButton.addEventListener('click', () => adjustTimeBySeconds(rack, slot, 60));

    const subtractMinuteButton = document.createElement('button');
    subtractMinuteButton.type = 'button';
    subtractMinuteButton.className = 'small-adjust-button danger';
    subtractMinuteButton.textContent = '-1 MIN';
    subtractMinuteButton.addEventListener('click', () => adjustTimeBySeconds(rack, slot, -60));

    const addHourButton = document.createElement('button');
    addHourButton.type = 'button';
    addHourButton.className = 'small-adjust-button';
    addHourButton.textContent = '+1 HOUR';
    addHourButton.addEventListener('click', () => adjustTimeBySeconds(rack, slot, 3600));

    const subtractHourButton = document.createElement('button');
    subtractHourButton.type = 'button';
    subtractHourButton.className = 'small-adjust-button danger';
    subtractHourButton.textContent = '-1 HOUR';
    subtractHourButton.addEventListener('click', () => adjustTimeBySeconds(rack, slot, -3600));

    quickRow.appendChild(setThreeButton);
    quickRow.appendChild(addMinuteButton);
    quickRow.appendChild(subtractMinuteButton);
    quickRow.appendChild(addHourButton);
    quickRow.appendChild(subtractHourButton);

    controls.appendChild(startButton);
    controls.appendChild(pauseButton);
    controls.appendChild(stopButton);

    card.appendChild(identityRow);
    card.appendChild(pizzaTabs);
    card.appendChild(display);
    card.appendChild(controls);
    card.appendChild(quickRow);

    slotGrid.appendChild(card);
    updateSlotIdentity(rack, slot);
  });
}

backButton.addEventListener('click', () => {
  showRackHome();
});

renderRackSelection();
showRackHome();
