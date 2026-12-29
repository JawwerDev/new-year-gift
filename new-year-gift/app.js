const giftScreen = document.getElementById('giftScreen');
const sceneScreen = document.getElementById('sceneScreen');
const giftBtn = document.getElementById('giftBtn');

giftBtn.addEventListener('click', function () {
  giftScreen.classList.add('hidden');
  sceneScreen.classList.remove('hidden');

  if (typeof window.resetWinterScene === 'function') {
    window.resetWinterScene();
  }
});