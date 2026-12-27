(() => {
  const toggle = document.getElementById('mode-toggle');
  const dock = document.getElementById('nav-dock');
  const frame = document.getElementById('game-view');
  const tabs = [...dock.querySelectorAll('.dock-tab:not(.mode-toggle)')];
  let gameMode = false;
  function setMode(on) {
    if (on && !frame.getAttribute('src')) frame.src = '/game/';
    gameMode = on;
    document.body.classList.toggle('game-mode', on);
    toggle.setAttribute('aria-checked', String(on));
    toggle.title = on ? 'Switch to profile' : 'Switch to game';
    tabs.forEach(tab => { tab.tabIndex = on ? -1 : 0; });
    frame.tabIndex = on ? 0 : -1;
  }
  // The old image tab is now the mode switch, not the host's home-tab action.
  toggle.addEventListener('click', event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    setMode(!gameMode);
  }, true);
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
