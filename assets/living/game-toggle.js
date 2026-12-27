(() => {
  const toggle = document.getElementById('mode-toggle');
  const profile = document.getElementById('profile-mode');
  const dock = document.getElementById('nav-dock');
  const frame = document.getElementById('game-view');
  const tabs = [...dock.querySelectorAll('.dock-tab')];
  let gameMode = false;
  function setMode(on) {
    if (on && !frame.getAttribute('src')) frame.src = '/game/';
    gameMode = on;
    document.body.classList.toggle('game-mode', on);
    toggle.setAttribute('aria-pressed', String(on));
    toggle.setAttribute('aria-label', on ? 'Return to portfolio' : 'Switch to game');
    toggle.title = on ? 'Return to portfolio' : 'Switch to game';
    profile.setAttribute('aria-hidden', String(on));
    tabs.forEach(tab => { tab.tabIndex = on ? -1 : 0; });
    frame.tabIndex = on ? 0 : -1;
  }
  toggle.addEventListener('click', () => setMode(!gameMode));
  frame.addEventListener('load', () => {
    try {
      const back = frame.contentDocument.querySelector('.back-link');
      if (back) back.addEventListener('click', event => {
        event.preventDefault();
        setMode(false);
        toggle.focus();
      });
    } catch (_) { /* The standalone game link is unchanged. */ }
  });
})();
