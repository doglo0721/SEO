const intro = document.getElementById('intro');
if (intro) {
  let seen = false;
  try {
    seen = sessionStorage.getItem('mamba-intro-seen') === 'yes';
  } catch {}
  if (!seen) {
    intro.showModal();
    try {
      sessionStorage.setItem('mamba-intro-seen', 'yes');
    } catch {}
  }
  byId('intro-enter').onclick = () => intro.close();
  intro.addEventListener("cancel", (event) => event.preventDefault());
}

const huntSocial = [
  {label:'追蹤 Threads', icon:'threads', href:''},
  {label:'加入 LINE', icon:'line', href:''}
];
function renderHuntSocial(target, caption) {
  if (!target) return;
  const profiles = huntSocial.filter(profile => profile.href);
  target.hidden = profiles.length === 0;
  if (target.hidden) return;
  const lead = document.createElement('p');
  lead.textContent = caption;
  const links = document.createElement('div');
  links.className = 'social-entries';
  for (const profile of profiles) {
    const link = document.createElement('a');
    link.className = 'social-entry social-' + profile.icon;
    link.href = profile.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const icon = new Image(18,18);
    icon.src = '/art/' + profile.icon + '.svg';
    icon.alt = '';
    link.append(icon, profile.label + ' ↗');
    links.append(link);
  }
  target.replaceChildren(lead, links);
}
renderHuntSocial(byId('hunt-clue-social'), '想收到新線索？追蹤黑曼巴先生。');
renderHuntSocial(byId('hunt-album-social'), '想追後續收寶紀錄？到黑曼巴先生的社群看看。');
renderHuntSocial(byId('hunt-reward-social'), '解鎖完成。追蹤黑曼巴先生，看看下一篇與新線索。');

const toy = document.createElement('div');
toy.innerHTML = `
<button id="quest-toggle" class="quest-toggle" type="button" aria-label="開啟本期寶匣" aria-haspopup="dialog">
  <span class="chest-art" aria-hidden="true">
    <span class="chest-light"></span>
    <span class="chest-coins"><i></i><i></i><i></i><i></i><i></i></span>
    <canvas class="chest-model" width="260" height="270"></canvas>
    <span class="chest-alert"></span>
  </span>
  <span class="chest-label">本期寶匣</span>
</button>
<dialog class="quest" id="quest" aria-labelledby="quest-title">
  <div class="quest-content">
    <button id="quest-close" class="close float-close" type="button" aria-label="關閉寶匣" autofocus>×</button>
    <div class="quest-art" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
    <div class="quest-body">
      <h2 id="quest-title">本期寶匣</h2>
      <ol class="quest-steps" aria-label="尋寶進度"><li>讀線索</li><li>找寶物</li><li>領取獎勵</li></ol>
      <p id="quest-status" role="status"></p>
      <section class="quest-reward" id="quest-reward" aria-labelledby="quest-reward-title" hidden>
        <p class="quest-reward-label">✦ 尋寶獎勵 · 百家樂技巧卡</p>
        <h3 id="quest-reward-title" tabindex="-1"></h3>
        <p id="quest-reward-copy"></p>
        <a href="/quiz">到隨堂小考練習 →</a>
      </section>
      <div class="hunt-social" id="quest-social" hidden></div>
      <button class="quest-action" id="quest-action" type="button"></button>
      <button class="quest-action" id="quest-next" type="button" hidden>挑戰下一關</button>
    </div>
  </div>
</dialog>`;
document.body.append(toy);
const quest = byId('quest');
const questToggle = byId('quest-toggle');
const action = byId('quest-action');

function renderQuest() {
  const progress = discovered ? 3 : located ? 2 : 1;
  quest.dataset.progress = String(progress);
  questToggle.dataset.progress = String(progress);
  quest.querySelectorAll('.quest-steps li').forEach((item, index) => {
    item.classList.toggle('complete', index + 1 <= progress);
    if (index + 1 === progress) item.setAttribute('aria-current', 'step');
    else item.removeAttribute('aria-current');
  });
  byId('quest-status').textContent = [
    '先看線索。到收寶紀錄用箭頭翻圖，找到對應畫面後點開，再按「找到本期寶物」。',
    '寶物找到了！打開寶匣領取技巧卡。',
    hasNextHuntRound() ? '技巧卡已解鎖，可以接著挑戰下一關。' : '目前的關卡已全部完成。新關卡開放後，可以從這裡接著玩。'
  ][progress - 1];
  byId('quest-next').hidden = !discovered || !hasNextHuntRound();
  const reward = byId('quest-reward');
  reward.hidden = !discovered;
  byId('quest-reward-title').textContent = discovered ? huntRounds[huntIndex].title : '';
  byId('quest-reward-copy').textContent = discovered ? huntRounds[huntIndex].reward : '';
  renderHuntSocial(byId('quest-social'), [
    '想收到新線索？追蹤黑曼巴先生。',
    '寶物到手。追蹤黑曼巴先生，看看之後的收寶紀錄。',
    '解鎖完成。到黑曼巴先生的社群看看新線索。'
  ][progress - 1]);
  action.textContent = ['查看本期線索', '開啟寶匣', '查看獎勵詳情'][progress - 1];
}

function openQuest() {
  renderQuest();
  if (!quest.open) quest.showModal();
}
questToggle.onclick = openQuest;
byId('quest-next').onclick = nextHuntRound;
byId('quest-close').onclick = () => quest.close();
quest.onclick = (event) => {
  if (event.target === quest) quest.close();
};
action.onclick = () => {
  if (discovered) {
    location.assign('/notes#next-article');
  } else if (located) {
    discovered = true;
    rememberProgress('found');
    renderQuest();
    quest.classList.add('unsealed');
    byId('quest-reward-title').focus();
    refreshArticle();
    document.dispatchEvent(new Event('treasure-opened'));
  } else {
    if (byId('issue-clue')) quest.close();
    location.assign('/notes#issue-clue');
  }
};
renderQuest();
