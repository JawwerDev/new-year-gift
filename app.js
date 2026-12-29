const giftScreen = document.getElementById('giftScreen');
const sceneScreen = document.getElementById('sceneScreen');
const giftBtn = document.getElementById('giftBtn');
const greetingTitle = document.getElementById('greetingTitle');
const bgMusic = document.getElementById('bgMusic');
const soundBtn = document.getElementById('soundBtn');

// Именное поздравление из ссылки вида ?name=Имя
const params = new URLSearchParams(window.location.search);
const recipientName = params.get('name');
if (recipientName && recipientName.trim()) {
  greetingTitle.textContent = `С Новым годом, ${recipientName.trim()}!`;
}

giftBtn.addEventListener('click', function () {
  giftScreen.classList.add('hidden');
  sceneScreen.classList.remove('hidden');

  if (typeof window.resetWinterScene === 'function') {
    window.resetWinterScene();
  }

  if (bgMusic) {
    bgMusic.volume = 0.45;
    bgMusic.play().catch(function () {
      // Если music.mp3 ещё не добавлен или браузер заблокировал автозапуск
    });
  }
});

if (soundBtn && bgMusic) {
  soundBtn.addEventListener('click', function () {
    bgMusic.muted = !bgMusic.muted;
    soundBtn.textContent = bgMusic.muted ? '🔇' : '🔊';
  });
}