/* ==========================================================================
   renda.js - creates the one shared object every other file adds to.
   This must be the FIRST script loaded in index.html.

   Why: we use plain <script> tags (no modules, no build tools), so files
   share code through this single global object instead of import/export.
   Example: dates.js defines Renda.dates, scheduling.js uses it.
   ========================================================================== */

window.Renda = {
  screens: {}   // each screen file registers itself here, e.g. Renda.screens.home
  // Everything else (Renda.dates, Renda.storage, Renda.habits ...) is added by its own file.
};
