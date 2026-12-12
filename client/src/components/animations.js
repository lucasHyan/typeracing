export const shakeElement = (element, intensity = 1) => {
  if (!element) {
    return;
  }

  element.getAnimations().forEach((animation) => animation.cancel());

  element.animate(
    [
      { transform: 'translateX(0)' },
      { transform: `translateX(${-8 * intensity}px)` },
      { transform: `translateX(${8 * intensity}px)` },
      { transform: `translateX(${-6 * intensity}px)` },
      { transform: `translateX(${6 * intensity}px)` },
      { transform: 'translateX(0)' }
    ],
    { duration: 300, easing: 'ease-in-out' }
  );
};
