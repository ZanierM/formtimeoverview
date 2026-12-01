/* Projector board. The existing page remains the content editor and data source. */
(() => {
  const query = new URLSearchParams(location.search);
  const classicButton = document.createElement('button');
  classicButton.type = 'button';
  classicButton.textContent = 'New board';
  classicButton.addEventListener('click', () => {
    query.delete('classic');
    location.search = query.toString();
  });
  document.getElementById('options-menu').appendChild(classicButton);
  if (query.get('classic') === '1') return;

  const host = document.createElement('div');
  host.id = 'new-board-host';
  host.style.visibility = 'hidden';
  document.body.appendChild(host);
  const legacyStyle = document.createElement('style');
  legacyStyle.textContent = 'body.board-active > header, body.board-active > #ticker-wrap, body.board-active > #main, body.board-active > #otd-bar { display:none!important; }';
  document.head.appendChild(legacyStyle);
  const root = host.attachShadow({ mode: 'open' });
  const stylesheet = document.createElement('link');
  stylesheet.rel = 'stylesheet';
  stylesheet.href = 'board.css?v=2026-11-30-1';
  stylesheet.addEventListener('load', () => {
    host.style.visibility = 'visible';
    document.body.classList.add('board-active');
    document.documentElement.classList.remove('board-loading');
  });
  stylesheet.addEventListener('error', () => {
    host.remove();
    document.body.classList.remove('board-active');
    document.documentElement.classList.remove('board-loading');
  });
  root.appendChild(stylesheet);
  const template = document.createElement('template');
  template.innerHTML = `
    <main class="board" id="board" aria-label="Form Time classroom board">
      <div class="season-lights" aria-hidden="true"></div>
      <section class="spine" aria-label="Session details and tutor controls">
        <div class="brand-row"><div><div class="brand">Form Time</div><div class="brand-sub">YEAR 12 · SIXTH FORM</div></div><img class="aster" src="mayfield-aster.png" alt="Mayfield aster"></div>
        <div class="dateblock"><nav class="day-tabs" aria-label="Choose form-time day"><button type="button" data-day="monday" aria-label="Monday">MON</button><button type="button" data-day="tuesday" aria-label="Tuesday">TUE</button><button type="button" data-day="wednesday" aria-label="Wednesday">WED</button><button type="button" data-day="thursday" aria-label="Thursday">THU</button><button type="button" data-day="friday" aria-label="Friday">FRI</button></nav><div class="date-numeral" id="date-numeral"></div><div class="month" id="month"></div><div class="year" id="year"></div></div>
        <div class="spine-rule"></div><div class="session-type" id="session-type"></div>
        <div class="pace" id="pace"><div class="pace-title" id="pace-title">TODAY’S STAGES</div><div class="pace-steps" id="pace-steps" role="group" aria-label="Activity stage"></div><div class="timer-zone"><span class="timer-display" id="timer-display">00:00</span><button class="timer-control" id="timer-control" type="button">Start</button></div></div>
      </section>
      <div class="canvas"><div class="canvas-top"><div class="canvas-type" id="canvas-type"></div><div class="canvas-step" id="stage-caption"></div></div><div class="board-notice" id="board-notice" hidden></div><div class="canvas-main" id="canvas-main" aria-live="polite"></div><div class="outcome"><strong id="outcome-label"></strong><span id="outcome-text"></span></div><div class="stage-controls"><button type="button" id="previous-stage">Previous stage</button><button type="button" class="primary" id="next-stage">Next stage</button><button type="button" class="question-swap" id="question-swap" hidden>Another question</button></div><div class="horizon" aria-label="Upcoming information"><div class="horizon-item"><span>NEXT WEEK’S ASSEMBLY</span><strong id="next-assembly"></strong><em id="assembly-week"></em></div><div class="horizon-item"><span>KEY DATE</span><strong id="key-date"></strong></div></div></div>
      <div class="assembly-canvas"><h2 id="closed-heading"></h2><p id="closed-message"></p><small id="closed-note"></small></div>
      <div class="board-options"><div class="board-options-menu" id="board-options-menu" hidden><button type="button" id="board-edit">Edit</button><button type="button" id="board-classic">Classic</button></div><button type="button" class="board-options-toggle" id="board-options-toggle" aria-label="Board options" aria-controls="board-options-menu" aria-expanded="false"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg></button></div>
    </main>`;
  root.appendChild(template.content.cloneNode(true));
  const $ = id => root.getElementById(id);
  const board = $('board');
  root.querySelector('.season-lights').innerHTML = '<span class="lamp"><i class="socket"></i><i class="bulb"></i></span>'.repeat(14);

  const state = { key: '', model: null, stage: 0, remaining: 0, tick: null, themeOverride: query.get('boardTheme'), pickerOpen: false };
  const make = (tag, className, value) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (value !== undefined && value !== null) el.textContent = String(value);
    return el;
  };
  const timeText = seconds => String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
  function stopTimer() {
    if (state.tick) clearInterval(state.tick);
    state.tick = null;
    $('timer-control').textContent = state.remaining === 0 ? 'Reset' : 'Start';
  }
  function paintTimer() {
    $('timer-display').textContent = timeText(state.remaining);
    $('timer-display').classList.toggle('done', state.remaining === 0);
  }
  function londonDate() {
    const values = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(new Date()).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
  }
  function seasonalNow() {
    if (state.themeOverride === 'december') return true;
    if (state.themeOverride === 'standard') return false;
    const date = londonDate();
    return date >= '2026-12-01' && date <= '2026-12-18';
  }
  function fitQuestion() {
    const q = root.querySelector('.canvas-main .question');
    if (!q || matchMedia('(max-width:710px)').matches) return;
    q.style.whiteSpace = 'nowrap';
    q.style.textWrap = 'nowrap';
    const available = q.clientWidth - 4;
    const range = document.createRange();
    range.selectNodeContents(q);
    let size = 61;
    q.style.fontSize = size + 'px';
    for (let i = 0; i < 3; i++) {
      const width = range.getBoundingClientRect().width;
      if (!width) break;
      size = Math.min(84, Math.max(27, Math.floor(size * available * .95 / width)));
      q.style.fontSize = size + 'px';
    }
    if (range.getBoundingClientRect().width > available) {
      q.style.whiteSpace = 'normal';
      q.style.textWrap = 'pretty';
      q.style.fontSize = 'clamp(32px,3.1vw,49px)';
    }
  }
  function nextAssembly(referenceDate) {
    const week = mondayOf(referenceDate);
    week.setDate(week.getDate() + 7);
    const entries = (S.assemblies || DEFAULTS.assemblies || []).filter(item => item.wc === isoDate(week));
    return { text: entries.length ? assemblySummary(entries) : 'No assembly listed', week: prettyWC(week) };
  }
  function nextKeyDate(referenceDate) {
    const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const start = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
    for (const entry of S.keyDates || []) {
      if (!entry) continue;
      const match = String(entry).match(/\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*(?:\s+(\d{4}))?/i);
      if (!match) return entry;
      const year = match[3] ? Number(match[3]) : referenceDate.getFullYear();
      const when = new Date(year, monthNames.indexOf(match[2].slice(0, 3).toLowerCase()), Number(match[1]));
      if (when >= start) return entry;
    }
    return 'No upcoming key date listed';
  }
  function selectedStory(date) {
    try {
      const story = JSON.parse(sessionStorage.getItem('ft-board-story-' + isoDate(date)) || 'null');
      return story && typeof story.title === 'string' && /^https:\/\//.test(story.link) ? story : null;
    } catch { return null; }
  }
  function modelFor(day, date) {
    if (day === 'friday') return { closed: true, heading: 'No form time.', message: 'Go straight to lessons.', note: 'Friday' };
    if (TERM2_DEVELOPMENT_DAYS.has(isoDate(date))) return { closed: true, heading: 'No form time.', message: 'Development day.', note: 'Follow the school timetable' };
    const assembly = assemblyForDay(day, date);
    if (assembly && !assembly.houseSpecific) return { closed: true, heading: 'Assembly today.', message: 'Go directly to ' + assembly.location + '.', note: 'No form-time activity today' };
    const notice = assembly?.houseSpecific ? `House assembly: ${assembly.location}. Other forms continue with today’s activity.` : '';
    if (day === 'wednesday' && isoDate(date) === '2026-12-02' && londonDate() === '2026-12-02') {
      return { type: 'Revision practice', label: 'Self quiz', quiet: true, notice,
        output: 'Check the accuracy of your self marking',
        stages: [{ name: 'Self quiz', seconds: 600, question: 'Look, cover, write, check', plan: [
          'Complete the look, cover, write, check activity as a means to practice your revision.',
          'Date your self quiz, label attempts (attempt 1, attempt 2) and check the accuracy of your self marking'
        ] }]
      };
    }
    if (day === 'monday') return { type: 'Prepare for your week', label: 'Quiet planning time', quiet: true, notice, output: 'Know your first step before you leave.', stages: [
      { name: 'Quiet time', seconds: 600, question: 'Prepare for your week.', plan: [
        'Check your timetable, deadlines and commitments.',
        'Choose one priority and spot one likely obstacle.',
        'Write your first action and when you will do it.'
      ], note: 'Use your planner or calendar. If you need help, speak to your tutor privately.' }
    ] };
    if (day === 'tuesday') {
      const story = selectedStory(date);
      const news = S.newsPrompt || DEFAULTS.newsPrompt;
      return { type: 'One Story', label: 'One story, three questions', notice, story, output: 'Name one thing to check before forming a view.', stages: [
        { name: 'Read', seconds: 90, context: story ? 'Read the chosen story together.' : 'Your tutor chooses one current story before the discussion.', question: news.question || 'What happened, and why is it news today?' },
        { name: 'Question', seconds: 120, context: 'Separate what the story reports from what you are assuming.', question: news.followUp || 'What would you want to know next?' },
        { name: 'Explain', seconds: 180, context: 'Give a reason, and name any uncertainty.', question: 'Why might this story matter to people affected?' }
      ] };
    }
    const wisdomDay = S.wisdomDay || 'wednesday';
    if (day === wisdomDay) {
      const selected = selectedQuestionForDate(date);
      return { type: 'Big Question', label: 'Take a position', notice, swap: true, output: 'Give a reason, a counterargument and what might change your mind.', stages: [
        { name: 'Decide', seconds: 60, context: 'Decide where you stand and why.', question: selected.question },
        { name: 'Challenge', seconds: 150, context: 'Listen for the strongest reason against your first view.', question: selected.followUp || 'What is the strongest counterargument?' },
        { name: 'Revisit', seconds: 180, context: 'You may keep or change your position.', question: 'What evidence would make you reconsider?' }
      ] };
    }
    const rotation = S.challengeRotation?.length ? S.challengeRotation : DEFAULTS.challengeRotation;
    const weekKey = isoDate(mondayOf(date));
    const challenge = TERM2_PLAN[weekKey]?.challenge || rotation[rotationIndexForWeek(date, rotation.length)];
    return { type: 'Quick Challenge', label: challenge.title || 'Make the call', notice, output: 'Agree on a recommendation and explain why it would work.', stages: [
      { name: 'Inspect', seconds: 90, context: challenge.scenario, question: challenge.question },
      { name: 'Decide', seconds: 120, context: 'Choose one practical response.', question: 'What would you do first, and why?' },
      { name: 'Defend', seconds: 180, context: 'Test your advice against another possibility.', question: challenge.followUp || 'What would change your decision?' }
    ] };
  }
  function renderStoryPicker(container, date) {
    const tools = make('div', 'story-tools');
    const choose = make('button', '', state.pickerOpen ? 'Hide story choices' : 'Choose a story');
    choose.type = 'button';
    choose.addEventListener('click', () => { state.pickerOpen = !state.pickerOpen; renderBoard(); });
    tools.appendChild(choose);
    const story = state.model.story;
    if (story) {
      const link = make('a', '', 'Open chosen article');
      link.href = story.link;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      tools.appendChild(link);
    }
    container.appendChild(tools);
    if (!state.pickerOpen) return;
    const picker = make('div', 'story-picker');
    const cached = (() => { try { return JSON.parse(localStorage.getItem('ft-news-cache') || 'null')?.items || []; } catch { return []; } })();
    const options = (typeof tickerItems !== 'undefined' && tickerItems.length ? tickerItems : cached)
      .filter(item => item?.title && /^https:\/\//.test(item.link || '')).slice(0, 8);
    if (options.length) options.forEach(item => {
      const button = make('button', '', item.title);
      button.type = 'button';
      button.addEventListener('click', () => {
        sessionStorage.setItem('ft-board-story-' + isoDate(date), JSON.stringify({ title: item.title, link: item.link }));
        state.pickerOpen = false;
        state.key = '';
        renderBoard();
      });
      picker.appendChild(button);
    });
    else {
      picker.appendChild(make('p', '', 'Headlines are unavailable. Choose a suitable story from BBC News.'));
      const link = make('a', '', 'Open BBC News');
      link.href = 'https://www.bbc.co.uk/news';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      picker.appendChild(link);
    }
    container.appendChild(picker);
  }
  function renderStage(date) {
    const model = state.model;
    const stage = model.stages[state.stage];
    $('stage-caption').textContent = model.quiet ? '10 MINUTES · WORK QUIETLY' : stage.name.toUpperCase() + ' · ' + timeText(stage.seconds);
    $('canvas-type').textContent = model.label;
    $('outcome-label').textContent = model.quiet ? 'BEFORE YOU LEAVE' : 'THE TAKEAWAY';
    $('outcome-text').textContent = model.output;
    $('pace-title').textContent = model.quiet ? 'QUIET TIME' : 'TODAY’S STAGES';
    const main = $('canvas-main');
    main.replaceChildren();
    if (stage.context) main.appendChild(make('p', 'context', stage.context));
    if (model.story && state.stage === 0) main.appendChild(make('p', 'story-headline', model.story.title));
    main.appendChild(make('h2', 'question', stage.question));
    if (stage.plan) {
      const list = make('ol', 'plan-list');
      stage.plan.forEach((item, index) => {
        const line = make('li');
        line.append(make('span', 'plan-number', index + 1), make('span', '', item));
        list.appendChild(line);
      });
      main.appendChild(list);
      if (stage.note) main.appendChild(make('p', 'quiet-note', stage.note));
    }
    if (model.type === 'One Story' && state.stage === 0) renderStoryPicker(main, date);
    $('pace-steps').replaceChildren();
    model.stages.forEach((step, index) => {
      const button = make('button', 'pace-step' + (state.stage === index ? ' active' : ''));
      button.type = 'button';
      button.setAttribute('aria-pressed', String(state.stage === index));
      button.append(make('strong', '', step.name), make('span', '', timeText(step.seconds)));
      button.addEventListener('click', () => selectStage(index));
      $('pace-steps').appendChild(button);
    });
    $('previous-stage').disabled = state.stage === 0;
    $('next-stage').disabled = state.stage === model.stages.length - 1;
    $('question-swap').hidden = !model.swap;
    requestAnimationFrame(fitQuestion);
  }
  function selectStage(index) {
    if (!state.model?.stages[index]) return;
    stopTimer();
    state.stage = index;
    state.remaining = state.model.stages[index].seconds;
    paintTimer();
    renderStage(contentDateForDay(currentDay()));
  }
  function renderBoard() {
    host.classList.toggle('seasonal', seasonalNow());
    const day = currentDay();
    const date = contentDateForDay(day);
    const model = modelFor(day, date);
    const key = isoDate(date) + '|' + day + '|' + (model.closed ? model.heading + model.message : model.type + model.stages[0].question + (model.story?.title || ''));
    if (key !== state.key) {
      stopTimer();
      state.key = key;
      state.stage = 0;
      state.remaining = model.closed ? 0 : model.stages[0].seconds;
      state.pickerOpen = false;
    }
    state.model = model;
    board.classList.toggle('assembly-mode', !!model.closed);
    board.classList.toggle('quiet-mode', !!model.quiet);
    root.querySelectorAll('.day-tabs button').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.day === day));
    });
    $('date-numeral').textContent = date.getDate();
    $('month').textContent = date.toLocaleDateString('en-GB', { month: 'long' }).toUpperCase();
    $('year').textContent = date.getFullYear();
    $('session-type').textContent = model.closed ? 'Assembly' : model.type;
    const assembly = nextAssembly(date);
    $('next-assembly').textContent = assembly.text;
    $('assembly-week').textContent = assembly.week;
    $('key-date').textContent = nextKeyDate(date);
    $('board-notice').hidden = !model.notice;
    $('board-notice').textContent = model.notice || '';
    if (model.closed) {
      $('closed-heading').textContent = model.heading;
      $('closed-message').textContent = model.message;
      $('closed-note').textContent = model.note;
      return;
    }
    paintTimer();
    $('timer-control').textContent = state.tick ? 'Pause' : state.remaining === 0 ? 'Reset' : 'Start';
    renderStage(date);
  }

  root.querySelectorAll('.day-tabs button').forEach(button => button.addEventListener('click', () => {
    const day = button.dataset.day;
    if (day === 'friday') showingFridayNoForm = true;
    else { showingFridayNoForm = false; document.getElementById('day-select').value = day; }
    renderAll();
    if (day === 'tuesday') fetchNews();
  }));
  const optionsToggle = $('board-options-toggle');
  const optionsMenu = $('board-options-menu');
  function closeOptions(restoreFocus = false) {
    optionsMenu.hidden = true;
    optionsToggle.setAttribute('aria-expanded', 'false');
    if (restoreFocus) optionsToggle.focus();
  }
  optionsToggle.addEventListener('click', () => {
    const opening = optionsMenu.hidden;
    optionsMenu.hidden = !opening;
    optionsToggle.setAttribute('aria-expanded', String(opening));
    if (opening) $('board-edit').focus();
  });
  root.addEventListener('click', event => {
    if (!event.target.closest('.board-options')) closeOptions();
  });
  root.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !optionsMenu.hidden) closeOptions(true);
  });
  $('board-edit').addEventListener('click', () => { closeOptions(); openEdit(); });
  $('board-classic').addEventListener('click', () => {
    const params = new URLSearchParams(location.search);
    params.set('classic', '1');
    location.search = params.toString();
  });
  $('previous-stage').addEventListener('click', () => selectStage(state.stage - 1));
  $('next-stage').addEventListener('click', () => selectStage(state.stage + 1));
  $('question-swap').addEventListener('click', () => { cycleBigQuestion(currentDay()); state.key = ''; renderBoard(); });
  $('timer-control').addEventListener('click', () => {
    if (!state.model || state.model.closed) return;
    if (state.remaining === 0) { selectStage(state.stage); return; }
    if (state.tick) { stopTimer(); return; }
    $('timer-control').textContent = 'Pause';
    state.tick = setInterval(() => {
      state.remaining = Math.max(0, state.remaining - 1);
      paintTimer();
      if (state.remaining === 0) stopTimer();
    }, 1000);
  });
  window.addEventListener('resize', () => requestAnimationFrame(fitQuestion));
  document.fonts.ready.then(fitQuestion);
  const originalRenderAll = renderAll;
  renderAll = function () { originalRenderAll(); renderBoard(); };
  const requestedDay = query.get('day');
  if (['monday', 'tuesday', 'wednesday', 'thursday'].includes(requestedDay)) {
    showingFridayNoForm = false;
    document.getElementById('day-select').value = requestedDay;
  } else if (requestedDay === 'friday') {
    showingFridayNoForm = true;
  }
  renderBoard();
  setInterval(renderBoard, 60000);
})();
