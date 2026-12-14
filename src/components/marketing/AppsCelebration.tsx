'use client';

import { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { App } from '@/lib/api-client';

interface AppsCelebrationProps {
  apps: App[];
}

export default function AppsCelebration({ apps }: AppsCelebrationProps) {
  useEffect(() => {
    // Check if there are any apps launching today
    const today = new Date();
    const launchingToday = apps.filter(app => {
      // Only celebrate apps that are actually available — a launch date alone
      // (e.g. an In Development app with a target date) isn't a launch.
      if (app.status !== 'Live' && app.status !== 'Active') return false;
      if (!app.launchDate) return false;
      const launchDate = new Date(app.launchDate);
      return (
        launchDate.getDate() === today.getDate() &&
        launchDate.getMonth() === today.getMonth() &&
        launchDate.getFullYear() === today.getFullYear()
      );
    });

    // Only show confetti if there are apps launching today
    if (launchingToday.length === 0) return;

    const fireConfetti = () => {
      const count = launchingToday.length > 0 ? 50 : 30;
      
      // Launch confetti from both sides
      confetti({
        particleCount: count,
        angle: 60,
        spread: 55,
        origin: { x: 0 },
        colors: ['#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#FF00FF', '#00FFFF'],
      });

      confetti({
        particleCount: count,
        angle: 120,
        spread: 55,
        origin: { x: 1 },
        colors: ['#FF0000', '#00FF00', '#0000FF', '#FFFF00', '#FF00FF', '#00FFFF'],
      });
    };

    // Fire initial confetti
    fireConfetti();

    // Continue with more confetti for a duration
    const duration = 5 * 1000;
    const animationEnd = Date.now() + duration;

    const interval = setInterval(() => {
      const timeLeft = animationEnd - Date.now();

      if (timeLeft <= 0) {
        clearInterval(interval);
        return;
      }

      fireConfetti();
    }, 400);

    return () => clearInterval(interval);
    // apps.length (not apps) is intentional: apps is a new array reference
    // every render, which would re-fire this effect (and the confetti) on
    // every render if it were a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apps.length]);

  return null;
} 