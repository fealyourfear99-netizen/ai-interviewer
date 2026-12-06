import type { ReactNode } from 'react';
import { motion } from 'motion/react';

interface RevealBlockProps {
  children: ReactNode;
  className?: string;
  delayIndex?: number;
}

/** Scroll reveal matching the motion budget: fade + 12px rise, 400ms, 60ms stagger, once per element. */
export function RevealBlock({ children, className = '', delayIndex = 0 }: RevealBlockProps) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{
        duration: 0.4,
        delay: delayIndex * 0.06,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {children}
    </motion.div>
  );
}
