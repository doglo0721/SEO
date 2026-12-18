function readActivity(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function writeActivity(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}

const quizQuestion = byId('quiz-question');
async function initQuiz() {
  const picker = byId('quiz-edition');
  let editions;
  try {
    const response = await fetch('/api/quiz/catalog', {cache:'no-store'});
    if (!response.ok) throw Error();
    editions = await response.json();
  } catch {
    editions = [...quizEditions];
  }
  editions.sort((a,b) => b.number-a.number || b.date.localeCompare(a.date));
  const bet = byId('quiz-bet');
  const table = byId('quiz-table');
  const next = byId('quiz-next');
  const coach = byId('quiz-coach');
  const feedback = byId('quiz-feedback');
  const custom = byId('quiz-amount');
  const chips = [...bet.querySelectorAll('[data-chip]')];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const walletKey = 'mamba-practice-points-v1';
  let balance = readActivity(walletKey, 10000);
  if (!Number.isSafeInteger(balance) || balance < 0) balance = 10000;
  let edition, progressKey, round, hands;
  let chip = '50';
  let phase = 'ready';
  const sides = ['player','banker','tie'];
  const stake = {banker:0,player:0,tie:0};
  let attempt;
  const betTotal = () => sides.reduce((total,side)=>total+stake[side],0);
  const submit = bet.querySelector('[type="submit"]');

  function updateStake() {
    for (const side of sides) {
      byId('bet-' + side).textContent = stake[side].toLocaleString('zh-TW') + ' 點';
    }
    byId('bet-total').textContent = betTotal().toLocaleString('zh-TW') + ' 點';
    byId('bet-clear').disabled = betTotal() === 0;
    submit.disabled = betTotal() === 0;
  }

  function clearStake() {
    stake.banker = stake.player = stake.tie = 0;
    attempt = null;
    updateStake();
  }

  for (const item of editions) {
    picker.add(new Option('第 ' + item.number + ' 期｜' + item.title + '｜' + item.date, String(item.number)));
  }

  function updateBalance() {
    byId('quiz-balance').textContent = balance.toLocaleString('zh-TW');
  }

  function selectChip(value) {
    chip = value;
    chips.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.chip === value)));
    byId('custom-chip').hidden = value !== 'custom';
    custom.required = value === 'custom';
    custom.disabled = value !== 'custom';
  }

  const points = baccarat.total;

  function setupCards() {
    const scores = ['player','banker'];
    for (const [offset, side] of scores.entries()) {
      const hand = byId('deal-' + side);
      hand.replaceChildren();
      byId('deal-' + side + '-score').textContent = '0';
      hands[side].forEach(([rank, suit], index) => {
        const card = document.createElement('span');
        card.className = 'deal-card';
        const third = index === 2;
        if (third) {
          card.classList.add('deal-third');
          card.hidden = true;
        }
        const order = third ? (side === 'banker' && hands.player.length === 3 ? 5 : 4) : index * 2 + offset;
        card.style.setProperty('--deal-order', String(order));
        card.dataset.order = String(order);
        const back = document.createElement('span');
        back.className = 'deal-back';
        back.setAttribute('aria-label', '蓋牌');
        back.setAttribute('role', 'img');
        const face = document.createElement('span');
        face.className = 'deal-face' + ('♥♦'.includes(suit) ? ' red' : '');
        face.setAttribute('aria-hidden', 'true');
        const pip = document.createElement('strong');
        pip.textContent = rank;
        const symbol = document.createElement('span');
        symbol.textContent = suit;
        face.append(pip, symbol);
        card.append(back, face);
        hand.append(card);
      });
    }
    table.classList.remove('flipped');
    delete table.dataset.winner;
  }

  const road = byId('quiz-road');
  const roadOpen = byId('quiz-road-open');
  const roadStatus = byId('quiz-road-status');
  const roadDialog = byId('road-dialog');
  const detail = byId('road-detail');
  const stage = detail.parentElement;
  let zoom=1, rotated=false;
  function roadSize() {
    if (!detail.naturalWidth) return;
    const available=stage.parentElement.clientWidth;
    const baseWidth=rotated?detail.naturalHeight:detail.naturalWidth;
    const scale=Math.min(1,(available-12)/baseWidth)*zoom;
    const width=detail.naturalWidth*scale;
    const height=detail.naturalHeight*scale;
    stage.style.width=(rotated?height:width)+'px';
    stage.style.height=(rotated?width:height)+'px';
    detail.style.width=width+'px';
    detail.style.height=height+'px';
    detail.style.transform='translate(-50%,-50%) rotate('+(rotated?90:0)+'deg)';
  }
  function showRoad(question) {
    roadOpen.hidden=true;
    roadStatus.hidden=true;
    road.removeAttribute('src');
    if (!question) return;
    const src=question.road || edition.road;
    if (!src) {
      roadStatus.textContent='本題的原始路單圖片尚未補上。';
      roadStatus.hidden=false;
      return;
    }
    road.alt=question.roadAlt || edition.roadAlt || '完整百家樂路單';
    road.onload=()=>{roadOpen.hidden=false;roadStatus.hidden=true;};
    road.onerror=()=>{roadOpen.hidden=true;roadStatus.textContent='路單圖片載入失敗，請重新整理再試。';roadStatus.hidden=false;};
    road.src=src;
  }
  roadOpen.onclick=()=>{
    zoom=1;rotated=false;
    detail.alt=road.alt;
    detail.onload=roadSize;
    detail.src=road.currentSrc;
    roadDialog.showModal();
    roadSize();
  };
  byId('road-zoom-in').onclick=()=>{zoom=Math.min(6,zoom*1.5);roadSize();};
  byId('road-zoom-out').onclick=()=>{zoom=Math.max(1,zoom/1.5);roadSize();};
  byId('road-rotate').onclick=()=>{rotated=!rotated;roadSize();};
  window.addEventListener('resize',()=>{if(roadDialog.open)roadSize();});

  function showRound() {
    const finished = round >= edition.rounds.length;
    phase = finished ? 'finished' : 'ready';
    byId('quiz-panel').classList.toggle('quiz-complete', finished);
    picker.disabled = false;
    bet.reset();
    clearStake();
    selectChip('50');
    updateBalance();
    byId('quiz-progress').textContent = '第 ' + edition.number + ' 期 · ' + edition.date + (finished ? ' · 已完成' : ' · 第 ' + (round + 1) + ' / ' + edition.rounds.length + ' 題');
    const question=edition.rounds[round];
    quizQuestion.textContent=finished?'本期練習已完成':question.title||'這顆你會怎麼打？';
    byId('quiz-context').textContent = finished ? '回看本期牌局，也可以重做練習。' : edition.rounds[round].context;
    showRoad(finished?null:question);
    byId('quiz-review').hidden = !finished;
    bet.hidden = finished;
    bet.querySelector('[type="submit"]').hidden = balance < 50;
    byId('quiz-refill').hidden = balance >= 50;
    table.hidden = finished;
    next.hidden = true;
    feedback.textContent = !finished && balance < 50 ? '點數不足 50，可補回 10,000 點再練習。' : '';
    if (finished) return;
    const openSides=question.options || ['player','banker'];
    for(const zone of bet.querySelectorAll('[data-bet-side]')) zone.hidden=!openSides.includes(zone.dataset.betSide);
    byId('deal-caption').textContent=question.mode==='simulation'?'模擬牌局':question.id&&!question.id.startsWith('legacy-')?'固定牌局':'牌面示意';
    hands=question.deck?baccarat.deal(question.deck):{player:[['A','♠'],['A','♠']],banker:[['A','♠'],['A','♠']]};
    setupCards();
  }

  function selectEdition() {
    edition = editions.find(item => String(item.number) === picker.value);
    progressKey = 'mamba-quiz-edition-' + edition.number;
    // Start each visit at the first question. The saved maximum remains historical progress.
    round = 0;
    byId('quiz-summary').textContent = edition.summary;
    showRound();
  }

  function flip(question,onReveal) {
    phase = 'flipping';
    picker.disabled = true;
    feedback.textContent = '翻牌中…';
    const reveal = () => {
      for (const side of ['player','banker']) {
        const score = byId('deal-' + side + '-score');
        score.textContent = String(points(hands[side]));
      }
      for (const face of table.querySelectorAll('.deal-face')) face.removeAttribute('aria-hidden');
      for (const back of table.querySelectorAll('.deal-back')) back.setAttribute('aria-hidden','true');
      phase = 'revealed';
      picker.disabled = false;
      table.dataset.winner = question.answer;
      onReveal();
    };
    // Paint the card backs before starting the flip animation.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const extras = [...table.querySelectorAll('.deal-third')];
      const showExtras = () => extras.forEach(card => { card.hidden = false; });
      table.classList.add('flipped');
      if (reducedMotion.matches) {
        showExtras();
        reveal();
        return;
      }
      if (extras.length) setTimeout(() => {
        for (const side of ['player','banker']) {
          byId('deal-' + side + '-score').textContent = String(points(hands[side].slice(0, 2)));
        }
        showExtras();
      }, 1080);
      setTimeout(reveal, extras.length === 2 ? 1890 : extras.length === 1 ? 1690 : 1080);
    }));
  }

  chips.forEach(button => button.onclick = () => {
    selectChip(button.dataset.chip);
    if (chip === 'custom') custom.focus();
  });
  for (const zone of bet.querySelectorAll('[data-bet-side]')) {
    zone.onclick = () => {
      if (phase !== 'ready') return;
      const amount = Number(chip === 'custom' ? custom.value : chip);
      if (!Number.isSafeInteger(amount) || amount < 50 || amount > 10000) {
        feedback.textContent = '每枚籌碼須是 50–10,000 點的整數。';
        if (chip === 'custom') custom.focus();
        return;
      }
      if (betTotal() + amount > 10000 || betTotal() + amount > balance) {
        feedback.textContent = betTotal() + amount > 10000 ? '本局合計最多 10,000 點。' : '可用娛樂點數不足。';
        return;
      }
      stake[zone.dataset.betSide] += amount;
      attempt=null;
      feedback.textContent = '';
      updateStake();
    };
  }
  byId('bet-clear').onclick = () => {
    clearStake();
    feedback.textContent = '';
  };
  bet.onsubmit = async (event) => {
    event.preventDefault();
    if (phase !== 'ready' || betTotal() < 50 || betTotal() > Math.min(10000, balance)) return;
    let question=edition.rounds[round];
    phase='submitting';
    picker.disabled=true;
    submit.disabled=true;
    bet.hidden=true;
    if (question.id) {
      try {
        attempt ||= crypto.randomUUID();
        const response=await fetch('/api/quiz/answer',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({id:question.id,attempt,stake})
        });
        const result=await response.json();
        if(!response.ok) throw Error(result.error);
        question={...question,...result};
        hands=baccarat.deal(question.deck);
        setupCards();
      } catch(error) {
        feedback.textContent=error.message || '暫時無法確認下注，請再試一次。';
        phase='ready';
        picker.disabled=false;
        submit.disabled=false;
        bet.hidden=false;
        return;
      }
    }
    const win=stake[question.answer];
    const loss=question.answer==='tie'?0:betTotal()-win;
    const profit=question.answer==='tie'?win*8:win;
    const delta=profit-loss;
    balance+=delta;
    writeActivity(walletKey,balance);
    table.scrollIntoView({block:'nearest'});
    flip(question,()=>{
      updateBalance();
      const change=(delta>0?'+':delta<0?'−':'')+Math.abs(delta).toLocaleString('zh-TW');
      feedback.textContent='本局 '+change+' 點。'+question.explanation;
      next.hidden = false;
      if (!loss) return;
      const winner = {player:'閒',banker:'莊',tie:'和'}[question.answer];
      byId('quiz-coach-copy').textContent = '這把先別急。閒家 ' + points(hands.player) + ' 點，莊家 ' +
        points(hands.banker) + ' 點，所以這把開' + winner + '。想再試一次，可以重新下注這把。';
      coach.showModal();
    });
  };
  next.onclick = () => {
    if (phase !== 'revealed') return;
    round++;
    writeActivity(progressKey, Math.max(round, readActivity(progressKey, 0)));
    showRound();
  };
  byId('quiz-continue').onclick = () => { coach.close(); next.click(); };
  byId('quiz-retry').onclick = () => {
    if (phase !== 'revealed') return;
    coach.close();
    showRound();
    chips[0].focus({preventScroll: true});
  };
  byId('quiz-refill').onclick = () => {
    if (balance >= 50 || phase !== 'ready') return;
    balance = 10000;
    writeActivity(walletKey, balance);
    showRound();
  };
  picker.onchange = selectEdition;
  byId('quiz-restart').onclick = () => { round = 0; showRound(); };
  if (editions.length) selectEdition();
  else {
    picker.disabled=true;bet.hidden=true;
    quizQuestion.textContent='目前沒有開放中的小考';
  }
}
if (quizQuestion) initQuiz().catch(error=>{
  byId('quiz-bet').hidden=true;
  byId('quiz-feedback').textContent='題庫暫時無法載入，請重新整理再試。';
  console.error(error);
});

const registration = byId('check-registration');
if (registration) {
  const key = 'mamba-local-check-in';
  const today = () => new Intl.DateTimeFormat('sv-SE', {timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
  let account = readActivity(key, null);
  const status = byId('check-status');
  const button = byId('check-button');
  const input = byId('check-id');

  function showAccount() {
    registration.hidden = Boolean(account);
    button.hidden = !account;
    button.disabled = account?.last === today();
    if (account) status.textContent = button.disabled ? '今天已簽到。' : '已建立簽到紀錄，可以簽到了。';
  }

  registration.addEventListener('submit', (event) => {
    event.preventDefault();
    const lineId = input.value.trim();
    if (!lineId) { status.textContent = '請先填寫 LINE ID。'; return; }
    const candidate = {lineId, last: null};
    if (!writeActivity(key, candidate)) { status.textContent = '目前無法儲存瀏覽器紀錄。'; return; }
    account = candidate;
    registration.reset();
    showAccount();
    button.focus();
  });

  button.onclick = () => {
    account = readActivity(key, null);
    const date = today();
    if (!account || account.last === date) { showAccount(); return; }
    const updated = {...account, last: date};
    if (!writeActivity(key, updated)) { status.textContent = '簽到未儲存，請再試一次。'; return; }
    account = updated;
    showAccount();
  };
  window.addEventListener('focus', showAccount);
  showAccount();
}
