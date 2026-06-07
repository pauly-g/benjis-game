// input.js — Keeps track of which keys Benji is pressing on the keyboard 🎮
//
// We store TWO things:
//   1. keys[] — which keys are HELD DOWN right now (for running left/right)
//   2. pressedThisFrame[] — which keys were JUST PRESSED this frame (for jump/dash/enter)
//
// The "just pressed" trick stops one tap of the jump key from triggering jump 60 times!

const Input = {
  keys: {},
  pressedThisFrame: {},
};

window.addEventListener('keydown', (e) => {
  // Only count as "just pressed" if it wasn't already held
  if (!Input.keys[e.code]) {
    Input.pressedThisFrame[e.code] = true;
  }
  Input.keys[e.code] = true;

  // Stop the page from scrolling when we use game keys
  const gameKeys = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter'];
  if (gameKeys.includes(e.code)) e.preventDefault();
});

window.addEventListener('keyup', (e) => {
  Input.keys[e.code] = false;
});

// Called at the end of every frame to forget what was "just pressed"
Input.endFrame = function () {
  this.pressedThisFrame = {};
};
