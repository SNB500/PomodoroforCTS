import { useCallback, useEffect, useRef, useState } from 'react'

export type PomodoroPhase = 'work' | 'break'
export type PomodoroStatus = 'idle' | 'running' | 'paused'

export interface UsePomodoroTimerOptions {
  workMinutes: number
  breakMinutes: number
  onPhaseComplete: (completedPhase: PomodoroPhase) => void
}

export interface UsePomodoroTimerReturn {
  phase: PomodoroPhase
  status: PomodoroStatus
  secondsLeft: number
  start: () => void
  pause: () => void
  reset: () => void
  setPresetOrCustom: (workMin: number, breakMin: number) => void
  setPhase: (phase: PomodoroPhase) => void
}

export function usePomodoroTimer({
  workMinutes,
  breakMinutes,
  onPhaseComplete,
}: UsePomodoroTimerOptions): UsePomodoroTimerReturn {
  const [phase, setPhase] = useState<PomodoroPhase>('work')
  const [status, setStatus] = useState<PomodoroStatus>('idle')
  const [secondsLeft, setSecondsLeft] = useState<number>(workMinutes * 60)

  const endAtRef = useRef<number | null>(null)
  const intervalRef = useRef<number | null>(null)
  const workMinutesRef = useRef(workMinutes)
  const breakMinutesRef = useRef(breakMinutes)
  const onPhaseCompleteRef = useRef(onPhaseComplete)

  useEffect(() => {
    workMinutesRef.current = workMinutes
    breakMinutesRef.current = breakMinutes
  }, [workMinutes, breakMinutes])

  useEffect(() => {
    onPhaseCompleteRef.current = onPhaseComplete
  }, [onPhaseComplete])

  const clearTimer = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const durationForPhase = useCallback(
    (p: PomodoroPhase): number =>
      p === 'work' ? workMinutesRef.current * 60 : breakMinutesRef.current * 60,
    [],
  )

  const start = useCallback(() => {
    const sec =
      status === 'paused' && secondsLeft > 0
        ? secondsLeft
        : durationForPhase(phase)
    endAtRef.current = Date.now() + sec * 1000
    setSecondsLeft(sec)
    setStatus('running')
  }, [status, secondsLeft, phase, durationForPhase])

  const pause = useCallback(() => {
    if (endAtRef.current) {
      const remaining = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000))
      setSecondsLeft(remaining)
    }
    endAtRef.current = null
    setStatus('paused')
  }, [])

  const reset = useCallback(() => {
    endAtRef.current = null
    setStatus('idle')
    setSecondsLeft(durationForPhase(phase))
  }, [phase, durationForPhase])

  const setPresetOrCustom = useCallback(
    (workMin: number, breakMin: number) => {
      workMinutesRef.current = workMin
      breakMinutesRef.current = breakMin
      endAtRef.current = null
      setStatus('idle')
      setSecondsLeft(durationForPhase(phase))
    },
    [phase, durationForPhase],
  )

  useEffect(() => {
    if (status !== 'running') {
      clearTimer()
      return undefined
    }
    if (intervalRef.current) return undefined
    intervalRef.current = window.setInterval(() => {
      if (!endAtRef.current) return
      const remaining = Math.max(0, Math.ceil((endAtRef.current - Date.now()) / 1000))
      if (remaining > 0) {
        setSecondsLeft(remaining)
        return
      }
      clearTimer()
      endAtRef.current = null
      const completedPhase = phase
      const nextPhase: PomodoroPhase = phase === 'work' ? 'break' : 'work'
      setPhase(nextPhase)
      setStatus('idle')
      setSecondsLeft(durationForPhase(nextPhase))
      onPhaseCompleteRef.current(completedPhase)
    }, 500)
    return () => clearTimer()
  }, [status, phase, clearTimer, durationForPhase])

  return {
    phase,
    status,
    secondsLeft,
    start,
    pause,
    reset,
    setPresetOrCustom,
    setPhase,
  }
}
