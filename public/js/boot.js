/* Runs in <head>. Marks the page as scripted so reveal animations can start hidden,
   and makes sure content is never left invisible if the main script fails to load. */
(function () {
  var root = document.documentElement;
  root.classList.add('js');
  setTimeout(function () {
    if (!window.__miReady) root.classList.add('no-reveal');
  }, 3500);
})();
