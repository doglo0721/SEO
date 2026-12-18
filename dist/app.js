const total = 23;
const huntRounds = [
  { record:3, clue:'找到「閒 1、莊 6」的藍色牌桌。', hint:'先看前 5 張。留意畫面左側的藍色牌桌。', title:'定額三局練習', reward:'在隨堂小考用虛擬點數連做三次，每次固定 100 點，先寫下自己的判斷。第三次結束就停，回頭檢查是否因為前一次猜錯就想加碼。', article:'/knowledge/baccarat-card-shoe-and-round-records' },
  { record:13, clue:'找到同一張截圖裡有兩位荷官，且下方寫著「閒 9、莊 8」的畫面。', hint:'先翻第 11 到 15 張。注意截圖上半部的粉色布景，以及下半部揭示的點數。', title:'先記、再翻、再覆盤', reward:'挑一段沒看過結局的牌局，先寫下局號和自己的猜測，再翻開結果。這張圖是閒 9、莊 8，結果是閒勝。若只看截圖就以為猜對，先核對局號或時間，確認看的確實是同一局。', article:'/knowledge/live-baccarat-from-table-to-screen' }
];
const progressKey = 'fuqi-treasure-journey';
let huntIndex = 0;
let discovered = false;
let located = false;
try {
  const state = JSON.parse(localStorage.getItem(progressKey));
  if (Number.isSafeInteger(state?.round) && state.round >= 0 && state.round < huntRounds.length) huntIndex = state.round;
  const saved = state?.status ?? localStorage.getItem('fuqi-treasure-issue-1');
  discovered = saved === 'found';
  located = discovered || saved === 'located';
} catch {}

function rememberProgress(value) {
  try {
    localStorage.setItem(progressKey, JSON.stringify({round:huntIndex,status:value}));
  } catch {}
}
function hasNextHuntRound() {
  return huntIndex + 1 < huntRounds.length;
}
function nextHuntRound() {
  if (!discovered || !hasNextHuntRound()) return;
  huntIndex += 1;
  located = discovered = false;
  rememberProgress('ready');
  location.assign('/notes?hunt=' + (huntIndex + 1) + '#issue-clue');
}
const byId = (id) => document.getElementById(id);
const viewer = byId('viewer');
const stage = byId('stage');
if (stage) {
  let index = 0;
  let closingViewer = false;
  const thumbs = byId('albumThumbs');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const thumbnails = Array.from({length: total}, (_, i) => {
    const position = i + 1;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'album-thumb';
    button.setAttribute('aria-label', '查看第 ' + position + ' 張');
    const image = document.createElement('img');
    image.src = 'media/thumb/' + position + '.webp';
    image.alt = '';
    image.loading = 'lazy';
    const number = document.createElement('span');
    number.textContent = String(position).padStart(2, '0');
    button.append(image, number);
    button.onclick = () => {
      if (i !== index) step(i - index);
    };
    thumbs.append(button);
    return button;
  });

  const hint = byId('hunt-hint');
  const hintText = byId('hunt-hint-text');
  hint.onclick = () => {
    hintText.hidden = !hintText.hidden;
    hint.setAttribute('aria-expanded', String(!hintText.hidden));
    hint.textContent = hintText.hidden ? '給我提示' : '收起提示';
  };

  function refreshHuntGuide() {
    const round = huntRounds[huntIndex];
    if (!located) {
      byId('hunt-title').textContent = '第 ' + (huntIndex + 1) + ' 關尋寶';
      byId('hunt-instruction').textContent = round.clue + '用箭頭換圖，找到後點大圖。';
      hintText.textContent = round.hint;
      return;
    }
    byId('hunt-title').textContent = discovered ? '本期已完成' : '已找到寶物';
    byId('hunt-instruction').textContent = discovered
      ? '可以從右下角寶匣回看已解鎖的文章。'
      : '點右下角的本期寶匣，再按「開啟寶匣」解鎖文章。';
    hint.hidden = true;
    hintText.hidden = true;
  }

  function render() {
    const position = index + 1;
    const src = 'media/record-' + position + '.jpg';
    const label = '收寶截圖第 ' + position + ' 張';
    const count = String(position).padStart(2, '0') + ' / ' + total;
    byId('shot').src = src;
    byId('shot').alt = label;
    byId('count').textContent = count;
    byId('mobileCount').textContent = count;
    for (const [i, button] of thumbnails.entries()) {
      if (i === index) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
    const selected = thumbnails[index];
    if (selected.offsetTop < thumbs.scrollTop) thumbs.scrollTop = selected.offsetTop - 3;
    if (selected.offsetTop + selected.offsetHeight > thumbs.scrollTop + thumbs.clientHeight) {
      thumbs.scrollTop = selected.offsetTop + selected.offsetHeight - thumbs.clientHeight + 3;
    }
    byId('viewerCount').textContent = count;
    if (viewer.open) {
      byId('full').src = src;
      byId('full').alt = label;
      byId('treasure').hidden = position !== huntRounds[huntIndex].record;
      byId('viewer-guide').textContent = position === huntRounds[huntIndex].record
        ? '這張就是線索。點下方按鈕繼續。'
        : '寶物在另一張。可用下方箭頭繼續找。';
      byId('claim').textContent = located ? '查看本期寶匣' : '✦ 找到本期寶物';
    }
  }

  function step(delta) {
    if (closingViewer) return;
    index = (index + delta + total) % total;
    render();
    if (!reduceMotion.matches && !closingViewer) {
      const activeImage = byId(viewer.open ? 'full' : 'shot');
      activeImage.getAnimations().forEach((animation) => animation.cancel());
      activeImage.animate(
        [{opacity: .42, transform: 'translateX(' + Math.sign(delta) * 18 + 'px)'}, {opacity: 1, transform: 'translateX(0)'}],
        {duration: 240, easing: 'ease-out'}
      );
    }
  }

  for (const id of ['previous', 'mobilePrevious', 'fullPrevious']) byId(id).onclick = () => step(-1);
  for (const id of ['next', 'mobileNext', 'fullNext']) byId(id).onclick = () => step(1);
  function viewerTransition(reverse = false) {
    const source = byId('shot').getBoundingClientRect();
    const target = byId('full');
    const dest = target.getBoundingClientRect();
    if (reduceMotion.matches || !dest.width || !dest.height) return;
    target.getAnimations().forEach((animation) => animation.cancel());
    const offset = 'translate(' + (source.left - dest.left) + 'px,' +
      (source.top - dest.top) + 'px) scale(' + source.width / dest.width + ',' +
      source.height / dest.height + ')';
    return target.animate(
      [{transform: offset, opacity: .65}, {transform: 'none', opacity: 1}],
      {duration: reverse ? 200 : 340, direction: reverse ? 'reverse' : 'normal', easing: 'cubic-bezier(.22,.72,.26,1)'}
    );
  }

  async function closeViewer() {
    if (closingViewer) return;
    closingViewer = true;
    viewer.classList.add('closing');
    try {
      await viewerTransition(true)?.finished;
    } catch {}
    viewer.close();
    viewer.classList.remove('closing');
    closingViewer = false;
  }

  byId('enlarge').onclick = () => {
    viewer.showModal();
    render();
    viewerTransition();
  };
  byId('close').onclick = closeViewer;
  viewer.addEventListener('click', (event) => {
    if (event.target === viewer) closeViewer();
  });
  viewer.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeViewer();
  });
  document.addEventListener('keydown', (event) => {
    if (!viewer.open && !stage.contains(document.activeElement)) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  let touchStart;
  stage.addEventListener('touchstart', (event) => {
    const touch = event.changedTouches[0];
    touchStart = {x: touch.clientX, y: touch.clientY};
  }, {passive: true});
  stage.addEventListener('touchend', (event) => {
    if (!touchStart) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - touchStart.x;
    const dy = touch.clientY - touchStart.y;
    touchStart = undefined;
    if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) {
      if (event.cancelable) event.preventDefault();
      step(dx < 0 ? 1 : -1);
    }
  }, {passive: false});

  byId('claim').onclick = () => {
    if (closingViewer || !viewer.open || index + 1 !== huntRounds[huntIndex].record) return;
    if (!located) {
      located = true;
      rememberProgress('located');
    }
    viewer.close();
    refreshHuntGuide();
    openQuest();
  };
  document.addEventListener('treasure-opened', refreshHuntGuide);
  refreshHuntGuide();
  render();
}

for (const video of document.querySelectorAll('video')) {
  video.addEventListener('play', () => {
    for (const other of document.querySelectorAll('video')) {
      if (other !== video) other.pause();
    }
  });
}

const nextArticle = byId('next-article');
function refreshArticle() {
  if (!nextArticle) return;
  const round = huntRounds[huntIndex];
  byId('hunt-clue-copy').textContent = round.clue + '在相簿點開截圖，再按「找到本期寶物」。';
  byId('hunt-reward-title').textContent = round.title;
  byId('unlocked').textContent = round.reward;
  byId('hunt-reward-link').href = round.article;
  byId('hunt-followup').hidden = !discovered;
  byId('hunt-next').hidden = !hasNextHuntRound();
  byId('hunt-complete').hidden = !discovered || hasNextHuntRound();
  byId('locked').hidden = discovered;
  byId('unlocked').hidden = !discovered;
  byId('lock-label').textContent = discovered ? '已解鎖' : '上鎖';
  if (discovered && location.hash === '#next-article') {
    nextArticle.classList.add('revealed');
    nextArticle.focus({preventScroll: true});
  }
}
refreshArticle();
if (byId('hunt-next')) byId('hunt-next').onclick = nextHuntRound;
