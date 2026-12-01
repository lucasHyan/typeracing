export const shakeElement = (element) => {
  if (!element) {
    return;
  }

  element.getAnimations().forEach((animation) => animation.cancel());

  element.animate(
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-8px)' },
      { transform: 'translateX(8px)' },
      { transform: 'translateX(-6px)' },
      { transform: 'translateX(6px)' },
      { transform: 'translateX(0)' }
    ],
    { duration: 300, easing: 'ease-in-out' }
  );
};
