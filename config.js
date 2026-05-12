/**
 * AnxietyCore — config.js
 * Supabase connection constants. Loaded once after supabase CDN.
 * READ-ONLY. Never import service role key here.
 */

// Guard against double-loading
if (typeof window.SUPABASE_URL === 'undefined') {
  window.SUPABASE_URL      = "https://djwyefuogphqewfjtjxc.supabase.co";
  window.SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImRqd3llZnVvZ3BocWV3Zmp0anhjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgwOTA5OTcsImV4cCI6MjA5MzY2Njk5N30.z9VVWw5YOwsTri5SWv7GHcCkwsPnkS-F11q5tm3yhIg";
  
  // Convenience aliases (some files use var, some use window.*)
  var SUPABASE_URL      = window.SUPABASE_URL;
  var SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY;
}
