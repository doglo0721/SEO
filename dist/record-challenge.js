import { levels } from './record-challenge-data.js';

const start = document.querySelector('#record-challenge-start');
const dialog = document.querySelector('#record-challenge');
const heading = document.querySelector('#record-level');
const video = dialog.querySelector('video');
const status = document.querySelector('#record-challenge-status');
const question = document.querySelector('#record-question');
const questionTitle = document.querySelector('#record-question-title');
const options = document.querySelector('#record-options');
const reward = document.querySelector('#record-reward');
const rewardTitle = document.querySelector('#record-reward-title');
const explanation = document.querySelector('#record-explanation');
const next = document.querySelector('#record-challenge-next');
let index = 0;

function showStatus(message = '') {
  status.textContent = message;
  status.hidden = !message;
}

function playLevel() {
  const level = levels[index];
  question.hidden = true;
  reward.hidden = true;
  options.replaceChildren();
  explanation.textContent = '';
  showStatus();
  if (!level) {
    heading.textContent = '收寶影片挑戰';
    showStatus('影片挑戰準備中，關卡上線後就能從第一關開始。');
    return;
  }

  heading.textContent = `第 ${index + 1} 關／共 ${levels.length} 關`;
  video.src = level.video;
  video.hidden = false;
  video.play().catch(() => {
    // The native play control stays available if the browser blocks autoplay.
  });
  heading.focus();
}

function chooseAnswer(choice) {
  if (question.hidden) return;
  const level = levels[index];
  if (choice !== level.correctIndex) {
    showStatus('再試一次。可以重看片段，再選一個答案。');
    return;
  }

  showStatus();
  question.hidden = true;
  video.pause();
  explanation.textContent = level.explanation;
  next.textContent = index + 1 === levels.length ? '完成挑戰' : '下一關';
  reward.hidden = false;
  rewardTitle.focus();
}

start.addEventListener('click', () => {
  index = 0;
  dialog.showModal();
  playLevel();
});

video.addEventListener('ended', () => {
  if (!dialog.open || !reward.hidden || !levels[index]) return;
  showStatus();
  options.replaceChildren(...levels[index].options.map((label, choice) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => chooseAnswer(choice));
    return button;
  }));
  question.hidden = false;
  questionTitle.focus();
});

video.addEventListener('error', () => {
  if (dialog.open && video.hasAttribute('src')) {
    showStatus('這支影片暫時無法播放，請關閉後重新開啟挑戰。');
  }
});

next.addEventListener('click', () => {
  index += 1;
  if (index < levels.length) {
    playLevel();
    return;
  }
  video.hidden = true;
  video.removeAttribute('src');
  video.load();
  reward.hidden = true;
  heading.textContent = '五關挑戰完成';
  heading.focus();
  showStatus('你已開啟全部寶箱。');
});

dialog.addEventListener('close', () => {
  video.pause();
  video.hidden = true;
  video.removeAttribute('src');
  video.load();
  start.focus();
});
