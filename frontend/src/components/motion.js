export const glide = { duration: 0.38, ease: [0.22, 1, 0.36, 1] };
export const snap = { type: "spring", stiffness: 420, damping: 32 };

export const reveal = {
  hidden: { opacity: 0, y: 22 },
  visible: { opacity: 1, y: 0, transition: glide },
};

export const stagger = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.09 } },
};
