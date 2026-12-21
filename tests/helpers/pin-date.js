/* Pins the browser's local date/time at a fixed starting point. The clock keeps
   running from there (timers, Date.now differences and rest countdowns behave
   normally). Call BEFORE page.goto. Synthetic dates only. */
async function pinDate(page, y, mo, d, h, mi){
  const t = new Date(y, mo - 1, d, h == null ? 12 : h, mi == null ? 0 : mi, 0).getTime();
  await page.addInitScript(function(target){
    if (window.__m165Pinned) return;
    window.__m165Pinned = true;
    const RealDate = Date;
    // Keep the first offset across reloads (per tab) so a reload never rewinds the clock.
    let off = target - RealDate.now();
    try {
      const saved = sessionStorage.getItem("__m165PinOff");
      if (saved !== null) off = Number(saved);
      else sessionStorage.setItem("__m165PinOff", String(off));
    } catch (e) {}
    function FD(){
      if (!(this instanceof FD)) return new RealDate(RealDate.now() + off).toString();
      if (arguments.length === 0) return new RealDate(RealDate.now() + off);
      return new (Function.prototype.bind.apply(RealDate, [null].concat(Array.prototype.slice.call(arguments))))();
    }
    FD.prototype = RealDate.prototype;
    FD.now = function(){ return RealDate.now() + off; };
    FD.UTC = RealDate.UTC;
    FD.parse = RealDate.parse;
    window.Date = FD;
  }, t);
}
// Day 1..4 = Fri Dec 18, Sat Dec 19, Sun Dec 20, Mon Dec 21, 2026
const PIN = { fri: [2026,12,18], sat: [2026,12,19], sun: [2026,12,20], mon: [2026,12,21] };
module.exports = { pinDate, PIN };
