import { useCallback, useEffect, useState } from 'react';

export type ReplaySpeed = 0.5 | 1 | 2;

export function useSessionReplay(totalSteps: number, enabled: boolean) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState<ReplaySpeed>(1);
  const [currentStep, setCurrentStep] = useState(
    totalSteps > 0 ? totalSteps - 1 : 0
  );

  useEffect(() => {
    setIsPlaying(false);
    setCurrentStep(totalSteps > 0 ? totalSteps - 1 : 0);
  }, [totalSteps, enabled]);

  useEffect(() => {
    if (!enabled || !isPlaying || totalSteps <= 1) {
      return;
    }

    const intervalMs = Math.round(1300 / speed);
    const timer = setInterval(() => {
      setCurrentStep((prev) => {
        if (prev >= totalSteps - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, intervalMs);

    return () => clearInterval(timer);
  }, [enabled, isPlaying, speed, totalSteps]);

  const togglePlay = useCallback(() => {
    if (totalSteps === 0) return;
    setIsPlaying((prev) => {
      if (!prev && currentStep >= totalSteps - 1) {
        setCurrentStep(0);
      }
      return !prev;
    });
  }, [currentStep, totalSteps]);

  const seek = useCallback(
    (step: number) => {
      const clamped = Math.max(0, Math.min(step, Math.max(totalSteps - 1, 0)));
      setCurrentStep(clamped);
    },
    [totalSteps]
  );

  const reset = useCallback(() => {
    setIsPlaying(false);
    setCurrentStep(0);
  }, []);

  return {
    isPlaying,
    speed,
    currentStep,
    togglePlay,
    setSpeed,
    seek,
    reset,
  };
}
