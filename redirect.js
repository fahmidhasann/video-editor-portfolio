/* The Studio moved to https://fahmidhasann.github.io/studio/ (Dec 2026).
   Send every old address, with its query and #section, to the same place there:
   /video-editor-portfolio/<path>  ->  /studio/<path>  */
(function () {
  var rest = location.pathname.replace(/^\/video-editor-portfolio\/?/, '');
  location.replace('/studio/' + rest + location.search + location.hash);
})();
