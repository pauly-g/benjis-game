// physics.js — Gravity and "did these two boxes touch?" 🧲
//
// Every thing in the game (player, enemies, eggs, platforms) is a box with
// position (x, y) and size (w, h). We check if two boxes overlap, and we
// pull the player downward each frame (gravity).
//
// Tricks that make jumping feel GREAT (10/10 platformer stuff!):
//   • Apex hang   — gravity is HALVED when you're near the top of a jump
//                   (the magic floaty pause every Mario game has 🌟)
//   • Corner correction — if your head clips the very corner of a platform
//                   on the way up, we nudge you over instead of bonking you
//                   down. Way less frustrating!
//   • One-way platforms — platforms tagged `oneWay: true` you can jump THROUGH
//                   from below and land ON from above.

const Physics = {
  GRAVITY: 0.7,        // how strong gravity is
  MAX_FALL: 14,        // top speed you can fall
  APEX_THRESHOLD: 1.5, // |vy| under this = "near the top of the jump"
  APEX_GRAVITY_MULT: 0.5, // halve gravity at the apex for hang time
  CORNER_NUDGE: 8,     // px — head-bonk corner correction radius

  // Returns true if two rectangles overlap (AABB collision)
  rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  },

  // Is a platform solid for the player at this moment?
  // One-way platforms only count when the player is FALLING and the player's
  // feet were at or above the platform top BEFORE this frame's vertical move.
  _isPlatformSolid(player, p, prevBottom) {
    if (!p.oneWay) return true;
    if (player.vy <= 0) return false;            // moving up — pass through
    return prevBottom <= p.y + 1;                // feet were above last frame
  },

  // Move the player by its velocity (vx, vy), bumping it out of platforms.
  // We move X first, then Y, so we can tell if we landed on top vs. hit a wall.
  movePlayerWithCollisions(player, platforms) {
    // --- Gravity with apex hang ---
    const nearApex = Math.abs(player.vy) < this.APEX_THRESHOLD && !player.onGround;
    const g = nearApex ? this.GRAVITY * this.APEX_GRAVITY_MULT : this.GRAVITY;
    player.vy = Math.min(player.vy + g, this.MAX_FALL);

    // --- Track previous bottom (for one-way pass-through) ---
    const prevBottom = player.y + player.h;

    // --- Horizontal ---
    player.x += player.vx;
    // Invisible wall at the left edge of the screen — bonk, don't fall off.
    if (player.x < 0) {
      player.x = 0;
      if (player.vx < 0) player.vx = 0;
    }
    for (const p of platforms) {
      if (p.oneWay) continue;  // one-way platforms never block horizontally
      if (this.rectsOverlap(player, p)) {
        if (player.vx > 0) player.x = p.x - player.w;   // hit left side of platform
        else if (player.vx < 0) player.x = p.x + p.w;   // hit right side of platform
        player.vx = 0;
      }
    }

    // --- Vertical ---
    player.y += player.vy;
    player.onGround = false;
    player.ridingPlatform = null;
    for (const p of platforms) {
      if (!this.rectsOverlap(player, p)) continue;
      if (!this._isPlatformSolid(player, p, prevBottom)) continue;

      if (player.vy > 0) {
        // Falling onto the top of a platform
        player.y = p.y - player.h;
        player.vy = 0;
        player.onGround = true;
        player.ridingPlatform = p;   // ride moving platforms
      } else if (player.vy < 0) {
        // 🤕 Head bonk — but first, try CORNER CORRECTION. If our head
        // barely clipped the corner of the platform (within CORNER_NUDGE px),
        // slide us sideways to clear it instead of stopping the jump. This
        // is the single biggest feel-fix in platformers.
        const overlapLeft  = (player.x + player.w) - p.x;       // how far we poke into the left edge
        const overlapRight = (p.x + p.w) - player.x;            // how far we poke into the right edge
        if (overlapLeft  > 0 && overlapLeft  <= this.CORNER_NUDGE) {
          player.x -= overlapLeft + 1;   // nudge LEFT, clear the platform
          continue;
        }
        if (overlapRight > 0 && overlapRight <= this.CORNER_NUDGE) {
          player.x += overlapRight + 1;  // nudge RIGHT, clear the platform
          continue;
        }
        // Real head bonk
        player.y = p.y + p.h;
        player.vy = 0;
      }
    }
  },
};
