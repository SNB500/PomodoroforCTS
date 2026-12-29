import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Activity, AlertTriangle, BarChart3, Bell, CheckCircle, Moon, Pause, Play, SkipBack, Sun, Upload, Volume2, VolumeX } from 'lucide-react'
import { cn, formatTime } from './utils'
import type { CustomAlarm } from './utils/alarmStorage'
import {
  saveCustomAlarm,
  getCustomAlarm,
  getAllCustomAlarms,
  deleteCustomAlarm,
  clearAllCustomAlarms,
} from './utils/alarmStorage'

// CTS Pomodoro configuration
const PRESETS = {
  light: { work: 15, break: 5 },
  medium: { work: 20, break: 5 },
  heavy: { work: 15, break: 7 },
} as const

type PresetKey = 'light' | 'medium' | 'heavy' | 'custom'

type BuiltInAlarmId = 'bell' | 'chime' | 'soft-pulse' | 'silent'

interface AppSettings {
  preset: PresetKey
  customWorkMin: number
  customBreakMin: number
  workAlarmId: string
  breakAlarmId: string
  volume: number
  muted: boolean
  autoSwitch: boolean
}

interface PainCheckIn {
  scale: 1 | 2 | 3 | 4 | 5
  timestamp: number
}

interface UserStats {
  totalSessions: number
  completedBreaks: number
  painChecks: PainCheckIn[]
  lastPainScale: number | null
}

interface Task {
  id: string
  text: string
  done: boolean
}

type TabKey = 'checkin' | 'exercises' | 'tasks' | 'stats'

const PRESET_LABELS: Record<Exclude<PresetKey, 'custom'>, string> = {
  light: 'Light 15/5',
  medium: 'Medium 20/5',
  heavy: 'Heavy 15/7',
}

const TAB_LABELS: Record<TabKey, string> = {
  checkin: 'Pain Check-In',
  exercises: 'Latihan Tangan',
  tasks: 'Quick Tasks',
  stats: 'Statistics',
}

const BUILT_IN_ALARMS: BuiltInAlarmId[] = ['bell', 'chime', 'soft-pulse', 'silent']

const BUILT_IN_ALARM_LABELS: Record<BuiltInAlarmId, string> = {
  bell: 'Bell',
  chime: 'Chime',
  'soft-pulse': 'Soft Pulse',
  silent: 'Silent',
}

// CTS hand exercises (5 total)
const EXERCISES = [
  {
    id: 'wrist-extensors',
    name: 'Wrist Extensors',
    desc: 'Extend your arm, pull fingers back gently with the other hand. Hold 15s.',
  },
  {
    id: 'wrist-flexors',
    name: 'Wrist Flexors',
    desc: 'Extend arm with palm down, pull fingers toward your body. Hold 15s.',
  },
  {
    id: 'tendon-glide',
    name: 'Tendon Glide',
    desc: 'Make a fist, then hook fingers, then straighten them fully. Repeat slowly.',
  },
  {
    id: 'thumb-touch',
    name: 'Thumb to Pinky',
    desc: 'Touch your thumb to each fingertip, forming a circle. Repeat 5x.',
  },
  {
    id: 'finger-lift',
    name: 'Finger Lift',
    desc: 'Place palm on table, lift each finger one at a time. Repeat 5x per finger.',
  },
]

// CTS pain scale recommendations
const PAIN_RECOMMENDATIONS: Record<number, string> = {
  1: 'Kenyamanan minimal. Lanjutkan preset saat ini.',
  2: 'Sadar ringan. Pertimbangkan untuk menyingkat interval kerja.',
  3: 'Nyeri sedang. Pertimbangkan preset lebih ringan atau istirahat lebih lama.',
  4: 'Nyeri signifikan. Berhenti dan istirahat, pertimbangkan preset lebih ringan.',
  5: 'Nyeri kuat. Berhenti bekerja, lakukan latihan, konsultasikan pedoman medis.',
}

const DEFAULT_SETTINGS: AppSettings = {
  preset: 'medium',
  customWorkMin: 25,
  customBreakMin: 5,
  workAlarmId: 'bell',
  breakAlarmId: 'bell',
  volume: 0.7,
  muted: false,
  autoSwitch: true,
}

const loadSettings = (): AppSettings => {
  try {
    const stored = localStorage.getItem('fokus-kita-settings')
    return stored ? { ...DEFAULT_SETTINGS, ...JSON.parse(stored) } : DEFAULT_SETTINGS
  } catch {
    return DEFAULT_SETTINGS
  }
}


const isBuiltInAlarmId = (id: string): id is BuiltInAlarmId =>
  BUILT_IN_ALARMS.includes(id as BuiltInAlarmId)

export function App() {
  // ---- Tema (Dark/Light) ----
  const loadTheme = (): 'light' | 'dark' | 'system' => {
    try {
      const stored = localStorage.getItem('fk_theme')
      return stored ? (stored as 'light' | 'dark' | 'system') : 'system'
    } catch {
      return 'system'
    }
  }

  // ---- Settings (persisted to localStorage) ----
  const [settings, setSettings] = useState<AppSettings>(loadSettings)
  const [theme, setTheme] = useState<'light' | 'dark' | 'system'>(loadTheme)
  const [customAlarms, setCustomAlarms] = useState<CustomAlarm[]>([])
  const [customAlarmsLoading, setCustomAlarmsLoading] = useState(false)

  useEffect(() => {
    const persist = {
      preset: settings.preset,
      customWorkMin: settings.customWorkMin,
      customBreakMin: settings.customBreakMin,
      workAlarmId: settings.workAlarmId,
      breakAlarmId: settings.breakAlarmId,
      volume: settings.volume,
      muted: settings.muted,
      autoSwitch: settings.autoSwitch,
    }
    localStorage.setItem('fokus-kita-settings', JSON.stringify(persist))
  }, [settings])

  const effectiveTheme = useMemo(() => {
    if (theme === 'system') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    }
    return theme
  }, [theme])

  useEffect(() => {
    const root = document.documentElement
    if (effectiveTheme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    try {
      localStorage.setItem('fk_theme', theme)
    } catch {
      // Ignore quota/private-mode errors
    }
  }, [effectiveTheme, theme])

  // Ikuti perubahan prefers-color-scheme saat mode system (dihapus)
  // useEffect(() => {
  //   if (theme !== 'system') return
  //   const media = window.matchMedia('(prefers-color-scheme: dark)')
  //   const handler = () => {
  //     // effectiveTheme is derived reactively; no DOM action needed here,
  //     // but we keep the listener registered to stay responsive.
  //   }
  //   media.addEventListener('change', handler)
  //   return () => media.removeEventListener('change', handler)
  // }, [theme])

  const {
    preset,
    customWorkMin,
    customBreakMin,
    workAlarmId,
    breakAlarmId,
    volume,
    muted,
    autoSwitch,
  } = settings

  const getPresetLabel = () => {
    if (preset === 'custom') {
      return `Custom ${customWorkMin}/${customBreakMin}`
    }
    return PRESET_LABELS[preset]
  }

  // ---- Stats (persisted to localStorage) ----
  const loadStats = (): UserStats => {
    try {
      const stored = localStorage.getItem('fokus-kita-stats')
      return stored ? JSON.parse(stored) : initialStats
    } catch {
      return initialStats
    }
  }

  const initialStats: UserStats = {
    totalSessions: 0,
    completedBreaks: 0,
    painChecks: [],
    lastPainScale: null,
  }

  const [userStats, setUserStats] = useState<UserStats>(loadStats)

  useEffect(() => {
    localStorage.setItem('fokus-kita-stats', JSON.stringify(userStats))
  }, [userStats])

  // ---- Tasks (persisted to localStorage) ----
  const [tasks, setTasks] = useState<Task[]>(() => {
    try {
      const stored = localStorage.getItem('fokus-kita-tasks')
      return stored ? JSON.parse(stored) : []
    } catch {
      return []
    }
  })
  const [newTask, setNewTask] = useState('')

  useEffect(() => {
    localStorage.setItem('fokus-kita-tasks', JSON.stringify(tasks))
  }, [tasks])

  // ---- Timer state ----
  const [isRunning, setIsRunning] = useState(false)
  const [isBreak, setIsBreak] = useState(false)
  const [timeLeft, setTimeLeft] = useState(0)
  const [painScale, setPainScale] = useState<number | null>(null)
  const [activeTab, setActiveTab] = useState<TabKey>('checkin')
  const [demoExercise, setDemoExercise] = useState<string | null>(null)
  const [demoSeconds, setDemoSeconds] = useState(0)

  // Refs
  const audioCtxRef = useRef<AudioContext | null>(null)
  const intervalRef = useRef<number | null>(null)
  const breakTimeoutRef = useRef<number | null>(null)
  const timeLeftRef = useRef(timeLeft)
  const activeSoundRef = useRef<(() => void) | null>(null)
  const demoIntervalRef = useRef<number | null>(null)
  const endAtRef = useRef<number | null>(null)
  useEffect(() => {
    timeLeftRef.current = timeLeft
  }, [timeLeft])

  // ---- Centralized audio controller (Web Audio API) ----
  const ensureAudioContext = useCallback(() => {
    if (!audioCtxRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return null
      audioCtxRef.current = new Ctx()
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {})
    }
    return audioCtxRef.current
  }, [])

  // Stops whatever sound is currently playing (oscillators or HTMLAudioElement).
  const stopActiveSound = useCallback(() => {
    activeSoundRef.current?.()
    activeSoundRef.current = null
  }, [])

  const playAlarm = useCallback(
    async (alarmId: string) => {
      if (muted) return
      stopActiveSound()
      if (alarmId === 'silent') return

      const ctx = ensureAudioContext()
      if (!ctx) return

      if (isBuiltInAlarmId(alarmId)) {
        const now = ctx.currentTime
        const vol = volume
        const stopFns: (() => void)[] = []

        const playTone = (
          freq: number,
          duration: number,
          startTime: number,
          type: OscillatorType = 'sine',
          v: number = 0.1,
        ) => {
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.type = type
          osc.frequency.setValueAtTime(freq, startTime)
          gain.gain.setValueAtTime(v, startTime)
          gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration)
          osc.connect(gain)
          gain.connect(ctx.destination)
          osc.start(startTime)
          osc.stop(startTime + duration)
          stopFns.push(() => {
            try {
              osc.stop(ctx.currentTime)
            } catch {}
            osc.disconnect()
            gain.disconnect()
          })
        }

        if (alarmId === 'bell') {
          playTone(880, 0.8, now, 'sine', vol)
          playTone(1175, 0.8, now, 'sine', vol)
        } else if (alarmId === 'chime') {
          playTone(523.25, 0.4, now, 'sine', vol)
          playTone(659.25, 0.4, now + 0.15, 'sine', vol)
          playTone(783.99, 0.8, now + 0.3, 'sine', vol)
        } else if (alarmId === 'soft-pulse') {
          playTone(440, 0.3, now, 'sine', vol)
          playTone(440, 0.3, now + 0.2, 'sine', vol)
        }

        activeSoundRef.current = () => {
          stopFns.forEach(fn => fn())
        }
      } else {
        // Custom alarm stored in IndexedDB
        const alarm = await getCustomAlarm(alarmId)
        if (!alarm) return
        const blob = new Blob([alarm.data], { type: alarm.type })
        const url = URL.createObjectURL(blob)
        const audio = new Audio(url)
        audio.volume = volume
        await audio.play().catch(() => {})
        activeSoundRef.current = () => {
          audio.pause()
          audio.src = ''
          URL.revokeObjectURL(url)
        }
      }
    },
    [muted, volume, ensureAudioContext, stopActiveSound],
  )

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopActiveSound()
    }
  }, [stopActiveSound])

  // Load custom alarms from IndexedDB on mount
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setCustomAlarmsLoading(true)
      try {
        const list = await getAllCustomAlarms()
        if (!cancelled) setCustomAlarms(list)
      } catch {
        // IndexedDB may be unavailable (e.g. private mode)
        if (!cancelled) setCustomAlarms([])
      } finally {
        if (!cancelled) setCustomAlarmsLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  // ---- Timer logic ----
  const durationFor = useCallback(
    (breakMode: boolean) => {
      if (preset === 'custom') {
        return breakMode ? customBreakMin : customWorkMin
      }
      const p = PRESETS[preset]
      return breakMode ? p.break : p.work
    },
    [preset, customWorkMin, customBreakMin],
  )

  const clearIntervalTimer = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const clearAllTimers = useCallback(() => {
    clearIntervalTimer()
    if (breakTimeoutRef.current) {
      clearTimeout(breakTimeoutRef.current)
      breakTimeoutRef.current = null
    }
  }, [clearIntervalTimer])

  const handleTimerEnd = useCallback(() => {
    clearIntervalTimer()
    endAtRef.current = null
    setIsRunning(false)
    // Play the alarm matching the transition direction (once)
    playAlarm(isBreak ? breakAlarmId : workAlarmId)

    const from = isBreak ? 'break' : 'work'
    const to = isBreak ? 'work' : 'break'
    console.warn('[FK_TIMER_TRANSITION]', { from, to, remainingMs: 0, isRunning: false })

    if (isBreak) {
      // Break ended -> back to work
      setUserStats(prev => ({ ...prev, completedBreaks: prev.completedBreaks + 1 }))
      setIsBreak(false)
      setTimeLeft(durationFor(false) * 60)
      if (autoSwitch) {
        setIsRunning(true)
      }
    } else {
      // Work ended -> break
      setUserStats(prev => ({ ...prev, totalSessions: prev.totalSessions + 1 }))
      setIsBreak(true)
      setTimeLeft(durationFor(true) * 60)
      if (autoSwitch) {
        setIsRunning(true)
      }
    }
  }, [isBreak, workAlarmId, breakAlarmId, durationFor, playAlarm, clearIntervalTimer, autoSwitch])

  // Tick the timer down every second while running.
  // State transitions happen inside setInterval callback (async context),
  // not synchronously in the effect body.
  useEffect(() => {
    if (!isRunning) {
      clearIntervalTimer()
      return undefined
    }
    if (intervalRef.current) return undefined
    intervalRef.current = window.setInterval(() => {
      const t = timeLeftRef.current
      if (t <= 1) {
        clearIntervalTimer()
        setTimeLeft(0)
        handleTimerEnd()
        return
      }
      setTimeLeft(t - 1)
      timeLeftRef.current = t - 1
    }, 1000)
    return () => clearIntervalTimer()
  }, [isRunning, handleTimerEnd, clearIntervalTimer])

  const toggleTimer = useCallback(() => {
    if (isRunning) {
      clearIntervalTimer()
      setIsRunning(false)
    } else {
      let secondsLeft = timeLeft
      if (secondsLeft <= 0) {
        secondsLeft = durationFor(isBreak) * 60
        setTimeLeft(secondsLeft)
      }
      setIsRunning(true)
    }
  }, [isRunning, timeLeft, isBreak, durationFor, clearIntervalTimer])

  const resetTimer = useCallback(() => {
    clearAllTimers()
    setIsRunning(false)
    setIsBreak(false)
    setTimeLeft(durationFor(false) * 60)
  }, [durationFor, clearAllTimers])

  const completeBreak = useCallback(() => {
    if (breakTimeoutRef.current) {
      clearTimeout(breakTimeoutRef.current)
      breakTimeoutRef.current = null
    }
    setUserStats(prev => ({ ...prev, completedBreaks: prev.completedBreaks + 1 }))
    setIsRunning(false)
    setIsBreak(false)
    setTimeLeft(0)
    setDemoExercise(null)
    setDemoSeconds(0)
  }, [])

  const startDemo = useCallback((exId: string) => {
    setDemoExercise(exId)
    setDemoSeconds(3)
    if (demoIntervalRef.current) clearInterval(demoIntervalRef.current)
    demoIntervalRef.current = window.setInterval(() => {
      setDemoSeconds(prev => {
        if (prev <= 1) {
          clearInterval(demoIntervalRef.current!)
          demoIntervalRef.current = null
          return 0
        }
        return prev - 1
      })
    }, 1000)
  }, [])

  const stopDemo = useCallback(() => {
    if (demoIntervalRef.current) {
      clearInterval(demoIntervalRef.current)
      demoIntervalRef.current = null
    }
    setDemoExercise(null)
    setDemoSeconds(0)
  }, [])

  const applyCustomDuration = useCallback(() => {
    if (!isRunning) {
      setTimeLeft(durationFor(false) * 60)
    }
  }, [isRunning, durationFor])

  // ---- Alarm slot setters ----
  const setWorkAlarm = useCallback((id: string) => {
    setSettings(prev => ({ ...prev, workAlarmId: id }))
  }, [])

  const setBreakAlarm = useCallback((id: string) => {
    setSettings(prev => ({ ...prev, breakAlarmId: id }))
  }, [])

  const playTestWorkAlarm = useCallback(() => {
    playAlarm(workAlarmId)
  }, [workAlarmId, playAlarm])

  const playTestBreakAlarm = useCallback(() => {
    playAlarm(breakAlarmId)
  }, [breakAlarmId, playAlarm])

  // ---- Custom alarm upload / delete ----
  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('audio/')) {
      alert('Pilih file audio (MP3/WAV/OGG).')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      alert('File terlalu besar. Maksimal 2 MB.')
      return
    }

    try {
      const arrayBuffer = await file.arrayBuffer()
      const alarm: CustomAlarm = {
        id: crypto.randomUUID(),
        name: file.name,
        type: file.type,
        data: arrayBuffer,
        size: file.size,
        createdAt: Date.now(),
      }
      await saveCustomAlarm(alarm)
      const list = await getAllCustomAlarms()
      setCustomAlarms(list)
      e.target.value = ''
    } catch {
      alert('Gagal menyimpan audio ke IndexedDB.')
    }
  }

  const handleDeleteCustomAlarm = useCallback(async (id: string) => {
    try {
      await deleteCustomAlarm(id)
      setCustomAlarms(prev => prev.filter(a => a.id !== id))
      setSettings(prev => {
        let next = prev
        if (prev.workAlarmId === id) next = { ...next, workAlarmId: 'bell' }
        if (prev.breakAlarmId === id) next = { ...next, breakAlarmId: 'bell' }
        return next
      })
    } catch {
      alert('Gagal menghapus audio custom.')
    }
  }, [])

  const handleClearAllCustomAlarms = useCallback(async () => {
    if (!window.confirm('Hapus semua audio custom?')) return
    try {
      await clearAllCustomAlarms()
      setCustomAlarms([])
      setSettings(prev => {
        let next = prev
        if (
          prev.workAlarmId !== 'bell' &&
          prev.workAlarmId !== 'chime' &&
          prev.workAlarmId !== 'soft-pulse' &&
          prev.workAlarmId !== 'silent'
        ) {
          next = { ...next, workAlarmId: 'bell' }
        }
        if (
          prev.breakAlarmId !== 'bell' &&
          prev.breakAlarmId !== 'chime' &&
          prev.breakAlarmId !== 'soft-pulse' &&
          prev.breakAlarmId !== 'silent'
        ) {
          next = { ...next, breakAlarmId: 'bell' }
        }
        return next
      })
    } catch {
      alert('Gagal menghapus audio custom.')
    }
  }, [])

  // ---- Tasks ----
  const addTask = () => {
    if (!newTask.trim()) return
    const task: Task = { id: crypto.randomUUID(), text: newTask.trim(), done: false }
    setTasks(prev => {
      const updated = [...prev, task]
      return updated
    })
    setNewTask('')
  }

  const toggleTask = (id: string) => {
    setTasks(prev => prev.map(t => (t.id === id ? { ...t, done: !t.done } : t)))
  }

  const removeTask = (id: string) => {
    setTasks(prev => prev.filter(t => t.id !== id))
  }

  // ---- Pain check-in ----
  const recordPainCheck = (scale: 1 | 2 | 3 | 4 | 5) => {
    // Klik angka yang sama akan melepas pilihan (toggle ke null).
    if (painScale === scale) {
      setPainScale(null)
      return
    }
    setUserStats(prev => {
      const now = Date.now()
      return {
        ...prev,
        painChecks: [...prev.painChecks, { scale, timestamp: now }],
        lastPainScale: scale,
      }
    })
    setPainScale(scale)
  }

  const getPainButtonClass = (scale: number) => {
    if (scale <= 2) return 'bg-sage text-sage-foreground'
    if (scale === 3) return 'bg-pain-mid text-pain-mid-foreground'
    return 'bg-amber text-amber-foreground'
  }

  // ---- Keyboard shortcut: Space (ignored when focused on inputs) ----
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== ' ') return
      const target = e.target as HTMLElement
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      ) {
        return
      }
      e.preventDefault()
      toggleTimer()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleTimer])

  const totalDuration = durationFor(isBreak)
  const formatted = formatTime(timeLeft)

  const presetButtons = [
    { key: 'light' as const, label: 'Light 15/5' },
    { key: 'medium' as const, label: 'Medium 20/5' },
    { key: 'heavy' as const, label: 'Heavy 15/7' },
    { key: 'custom' as const, label: 'Custom' },
  ] as const

  const alarmPresetButtons = (alarmId: string, onSelect: (id: string) => void) => (
    <div className="flex flex-wrap gap-1 mb-2">
      {BUILT_IN_ALARMS.map(id => (
        <button
          key={id}
          type="button"
          onClick={() => onSelect(id)}
          aria-pressed={alarmId === id}
          className={cn(
            'rounded-md border px-2 py-1.5 text-xs font-medium transition-colors',
            alarmId === id
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:bg-muted/50',
          )}
        >
          {BUILT_IN_ALARM_LABELS[id]}
        </button>
      ))}
    </div>
  )

  return (
    <div className="min-h-screen bg-background text-foreground px-4 py-6">
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <header className="flex flex-col items-center gap-2 mb-8">
          <h1 className="text-3xl font-bold tracking-tight">FokusKita CTS</h1>
          <div className="flex items-center gap-2 rounded-full border bg-card px-3 py-1">
            <span className="text-xs font-medium text-muted-foreground">Preset aktif</span>
            <span className="text-xs font-semibold">{getPresetLabel()}</span>
          </div>

          {/* Preset selector */}
          <div className="flex flex-wrap justify-center gap-2 mt-3">
            {presetButtons.map(btn => (
              <button
                key={btn.key}
                type="button"
                onClick={() => setSettings(prev => ({ ...prev, preset: btn.key }))}
                className={cn(
                  'rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                  preset === btn.key
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted/50',
                )}
              >
                {btn.label}
              </button>
            ))}
          </div>

          {/* Theme toggle */}
          <div className="mt-4">
            <button
              type="button"
              onClick={() =>
                setTheme(prev => (prev === 'system' ? 'light' : prev === 'light' ? 'dark' : 'system'))
              }
              className="rounded-md border px-3 py-1.5 text-xs font-medium transition-colors"
              aria-label={`Ganti tema ke ${theme === 'system' ? 'Terang' : theme === 'light' ? 'Gelap' : 'Sistem'}`}
            >
              {theme === 'system' ? (
                <>
                  <Moon className="mr-2 h-4 w-4" /> Sistem
                </>
              ) : theme === 'light' ? (
                <>
                  <Moon className="mr-2 h-4 w-4" /> Gelap
                </>
              ) : (
                <>
                  <Sun className="mr-2 h-4 w-4" /> Terang
                </>
              )}
            </button>
          </div>

          {/* Custom duration form (only when Custom preset selected) */}
          {preset === 'custom' && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
              <label className="text-xs text-muted-foreground flex items-center gap-1">
                Kerja
                <input
                  type="number"
                  min="1"
                  max="120"
                  value={customWorkMin}
                  onChange={e =>
                    setSettings(prev => ({
                      ...prev,
                      customWorkMin: Math.max(1, Math.min(120, parseInt(e.target.value) || 1)),
                    }))
                  }
                  className="w-10 rounded border px-1 py-1 text-xs text-center"
                />
                {' menit'}
              </label>
              <label className="text-xs text-muted-foreground flex items-center gap-1">
                Istirahat
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={customBreakMin}
                  onChange={e =>
                    setSettings(prev => ({
                      ...prev,
                      customBreakMin: Math.max(1, Math.min(60, parseInt(e.target.value) || 1)),
                    }))
                  }
                  className="w-10 rounded border px-1 py-1 text-xs text-center"
                />
                {' menit'}
              </label>
              <button
                type="button"
                onClick={applyCustomDuration}
                className="rounded-md border px-3 py-1.5 text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90"
              >
                Terapkan
              </button>
            </div>
          )}
        </header>

        {/* Timer card (centered) */}
        <section className="rounded-2xl border bg-card p-6 mb-8 shadow-sm">
          <div className="flex items-center justify-between mb-1">
            <span className="text-sm font-medium text-muted-foreground">
              {isBreak ? 'Istirahat' : 'Kerja'}
            </span>
            <span className="text-xs font-semibold rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
              {getPresetLabel()}
            </span>
          </div>

          <div className="flex items-center justify-center gap-3 mb-2">
            <span className={cn('inline-block w-2.5 h-2.5 rounded-full bg-primary', isRunning && 'pulse-dot')} />
            <div className="font-mono text-6xl font-bold tabular-nums text-foreground">
              {formatted}
            </div>
            <span className={cn('inline-block w-2.5 h-2.5 rounded-full bg-primary', isRunning && 'pulse-dot')} />
          </div>

          <div className="w-full bg-muted/30 rounded-full h-1.5 mb-4 overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-1000 ease-out"
              style={{ width: `${Math.round((timeLeft / (totalDuration * 60)) * 100)}%` }}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={toggleTimer}
              disabled={false}
              className="btn-glow btn-press flex-1 min-w-[120px] rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none"
              aria-pressed={isRunning}
            >
              {isRunning ? (
                <><Pause className="mr-2 h-4 w-4" /> Pause</>
              ) : (
                <><Play className="mr-2 h-4 w-4" /> Start</>
              )}
            </button>
            <button
              type="button"
              onClick={resetTimer}
              className="rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors"
              title="Reset timer"
            >
              <SkipBack className="mr-2 h-4 w-4" /> Reset
            </button>
            {isBreak && (
              <button
                type="button"
                onClick={completeBreak}
                className="flex-1 min-w-[120px] rounded-xl border bg-destructive text-destructive-foreground px-4 py-2.5 text-sm font-medium transition-colors"
              >
                Done Break
              </button>
            )}
          </div>

          <p className="text-xs text-muted-foreground mt-4 text-center">
            Tekan{' '}
            <kbd className="rounded border px-1.5 py-0 font-mono text-xs">Space</kbd>{' '}
            untuk memulai / menjeda timer.
          </p>
        </section>

        {/* Alarm settings - separate Work / Break slots */}
        <section className="mt-5 rounded-lg border bg-card p-4">
          <div className="flex items-center gap-2 mb-4">
            <Bell className="h-4 w-4 text-muted-foreground" />
            <h3 className="text-xs font-medium text-muted-foreground">Pengaturan Alarm</h3>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 mb-4">
            {/* Work Alarm */}
            <div className="rounded-lg border p-3">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-semibold text-foreground">Work Alarm</span>
                <span className="text-xs text-muted-foreground">(kerja → istirahat)</span>
              </div>
              {alarmPresetButtons(workAlarmId, setWorkAlarm)}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={playTestWorkAlarm}
                  className="flex-1 rounded-md border px-3 py-2 text-sm hover:bg-muted/50"
                >
                  Test Work Alarm
                </button>
                <button
                  type="button"
                  onClick={() => setBreakAlarm(workAlarmId)}
                  className="rounded-md border px-3 py-2 text-xs hover:bg-muted/50"
                >
                  Samakan dengan Break
                </button>
              </div>
              {workAlarmId !== 'bell' &&
                workAlarmId !== 'chime' &&
                workAlarmId !== 'soft-pulse' &&
                workAlarmId !== 'silent' && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Custom: {customAlarms.find(a => a.id === workAlarmId)?.name || workAlarmId}
                </p>
              )}
            </div>

            {/* Break Alarm */}
            <div className="rounded-lg border p-3">
              <div className="flex items-center gap-2 mb-2">
                <span className="text-xs font-semibold text-foreground">Break Alarm</span>
                <span className="text-xs text-muted-foreground">(istirahat → kerja)</span>
              </div>
              {alarmPresetButtons(breakAlarmId, setBreakAlarm)}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={playTestBreakAlarm}
                  className="flex-1 rounded-md border px-3 py-2 text-sm hover:bg-muted/50"
                >
                  Test Break Alarm
                </button>
                <button
                  type="button"
                  onClick={() => setWorkAlarm(breakAlarmId)}
                  className="rounded-md border px-3 py-2 text-xs hover:bg-muted/50"
                >
                  Samakan dengan Work
                </button>
              </div>
              {breakAlarmId !== 'bell' &&
                breakAlarmId !== 'chime' &&
                breakAlarmId !== 'soft-pulse' &&
                breakAlarmId !== 'silent' && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Custom: {customAlarms.find(a => a.id === breakAlarmId)?.name || breakAlarmId}
                </p>
              )}
            </div>
          </div>

          {/* Mute / volume (global) */}
          <div className="flex items-center gap-2 mb-4">
            <button
              type="button"
              onClick={() => setSettings(prev => ({ ...prev, muted: !prev.muted }))}
              className={cn(
                'rounded-md border px-3 py-2 text-sm',
                muted ? 'bg-destructive/10 text-destructive border-destructive/30' : 'hover:bg-muted/50',
              )}
              aria-label={muted ? 'Nyalakan suara' : 'Matikan suara'}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              {muted ? ' Mute' : 'Unmute'}
            </button>
            <span className="text-xs text-muted-foreground flex items-center gap-1">
              Volume
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={volume}
                onChange={e =>
                  setSettings(prev => ({ ...prev, volume: parseFloat(e.target.value) }))
                }
                className="w-24 h-1 bg-muted rounded-lg appearance-none cursor-pointer accent-primary"
                disabled={muted}
              />
            </span>
          </div>

          {/* Auto Switch setting */}
          <div className="flex items-center gap-2 mb-4">
            <button
              type="button"
              onClick={() => setSettings(prev => ({ ...prev, autoSwitch: !prev.autoSwitch }))}
              className={cn(
                'rounded-md border px-3 py-2 text-sm',
                autoSwitch ? 'bg-primary/10 text-primary' : 'hover:bg-muted/50',
              )}
              aria-label={autoSwitch ? 'Matikan auto-switch' : 'Aktifkan auto-switch'}
            >
              <Bell className="h-4 w-4 mr-2" />
              {autoSwitch ? 'Auto-Switch Aktif' : 'Auto-Switch Off'}
            </button>
            <span className="text-xs text-muted-foreground">
              Timer berpindah otomatis work ↔ break
            </span>
          </div>

          {/* Custom audio library (IndexedDB) */}
          <div className="mt-4 rounded-lg border bg-muted/50 p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-muted-foreground">
                Audio Custom (IndexedDB)
              </span>
              {customAlarms.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllCustomAlarms}
                  className="text-xs text-destructive underline hover:text-destructive"
                >
                  Hapus Semua
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 mb-3">
              <input
                type="file"
                accept="audio/*"
                id="custom-alarm-file"
                className="hidden"
                onChange={handleAudioFileUpload}
              />
              <label
                htmlFor="custom-alarm-file"
                className="flex-1 rounded-md border px-3 py-2 text-sm hover:bg-muted/50 cursor-pointer"
              >
                <Upload className="mr-2 h-4 w-4" /> Upload Audio
              </label>
              <span className="text-xs text-muted-foreground">MP3/WAV/OGG maks. 2 MB</span>
            </div>

            {customAlarmsLoading ? (
              <p className="text-xs text-muted-foreground">Memuat...</p>
            ) : customAlarms.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Belum ada audio custom diupload.
              </p>
            ) : (
              <ul className="space-y-1">
                {customAlarms.map(alarm => (
                  <li
                    key={alarm.id}
                    className="flex items-center justify-between rounded bg-card p-2 border text-xs"
                  >
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span className="font-medium truncate">{alarm.name}</span>
                      <span className="text-muted-foreground ml-1 truncate">
                        ({(alarm.size / 1024).toFixed(1)} KB)
                      </span>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => playAlarm(alarm.id)}
                        className="rounded border px-2 py-1 text-xs hover:bg-muted/50"
                        aria-label={`Putar pratinjau ${alarm.name}`}
                      >
                        Putar
                      </button>
                      <button
                        type="button"
                        onClick={() => setWorkAlarm(alarm.id)}
                        aria-pressed={workAlarmId === alarm.id}
                        className={cn(
                          'rounded border px-2 py-1 text-xs',
                          workAlarmId === alarm.id
                            ? 'bg-primary text-primary-foreground'
                            : 'hover:bg-muted/50',
                        )}
                      >
                        Work
                      </button>
                      <button
                        type="button"
                        onClick={() => setBreakAlarm(alarm.id)}
                        aria-pressed={breakAlarmId === alarm.id}
                        className={cn(
                          'rounded border px-2 py-1 text-xs',
                          breakAlarmId === alarm.id
                            ? 'bg-primary text-primary-foreground'
                            : 'hover:bg-muted/50',
                        )}
                      >
                        Break
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomAlarm(alarm.id)}
                        className="text-destructive underline text-xs hover:text-destructive"
                        aria-label={`Hapus ${alarm.name}`}
                      >
                        ×
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Tabs */}
        <div className="flex gap-1 mb-4 border-b border-background/60 pb-2">
          {(['checkin', 'exercises', 'tasks', 'stats'] as TabKey[]).map(key => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={cn(
                'px-3 py-1.5 text-sm rounded-md transition-colors',
                activeTab === key
                  ? 'bg-primary text-primary-foreground font-medium'
                  : 'text-muted-foreground hover:bg-muted/50',
              )}
            >
              {TAB_LABELS[key]}
            </button>
          ))}
        </div>

        {/* Tab panels */}
        <div className="space-y-4">
          {/* Pain Check-In */}
          {activeTab === 'checkin' && (
            <section className="rounded-xl border bg-card p-4">
              <h2 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" /> Pain Check-In
              </h2>
              <div className="flex gap-2 mb-3">
                {([1, 2, 3, 4, 5] as const).map(scale => (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => recordPainCheck(scale)}
                    aria-pressed={painScale === scale}
                    className={cn(
                      'flex-1 rounded-md border px-2 py-2 text-xs font-medium transition-colors',
                      painScale === scale
                        ? getPainButtonClass(scale)
                        : 'text-muted-foreground hover:bg-muted/50',
                    )}
                  >
                    {scale}
                  </button>
                ))}
              </div>
              {painScale ? (
                <div className="rounded-lg bg-muted/50 p-3 text-sm">
                  <span className="font-semibold text-foreground block mb-1">Rekomendasi preset:</span>
                  <span className="text-muted-foreground">{PAIN_RECOMMENDATIONS[painScale]}</span>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Pilih skala nyeri 1–5 selama istirahat untuk mendapatkan rekomendasi preset.
                </p>
              )}

              <div className="mt-4">
                <h3 className="text-xs font-medium text-muted-foreground mb-2">Riwayat singkat</h3>
                {userStats.painChecks.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Belum ada catatan check-in.</p>
                ) : (
                  <ul className="space-y-1 text-xs">
                    {userStats.painChecks.slice().reverse().slice(0, 8).map(check => (
                      <li key={check.timestamp} className="flex justify-between">
                        <span className="font-medium">Skala {check.scale}</span>
                        <span className="text-muted-foreground">
                          {new Date(check.timestamp).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>
          )}

          {/* Hand Exercises */}
          {activeTab === 'exercises' && (
            <section className="rounded-xl border bg-card p-4">
              <h2 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
                <Activity className="h-4 w-4" /> Latihan Tangan untuk CTS
              </h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {EXERCISES.map(ex => {
                  const isDemoing = demoExercise === ex.id
                  const isRecommended = isBreak && ex.id === 'wrist-extensors'
                  const animClass =
                    ex.id === 'wrist-extensors'
                      ? 'ex-wrist-extend'
                      : ex.id === 'wrist-flexors'
                      ? 'ex-wrist-flex'
                      : ex.id === 'tendon-glide'
                      ? 'ex-tendon-glide'
                      : ex.id === 'thumb-touch'
                      ? 'ex-thumb-pinky'
                      : 'ex-finger-lift'
                  return (
                    <div
                      key={ex.id}
                      className={cn(
                        'rounded-lg border p-3 text-sm hover:bg-muted/50 transition-colors',
                        isRecommended && 'ring-2 ring-primary/40 bg-primary/5',
                      )}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <div className="font-medium text-foreground">{ex.name}</div>
                        {isRecommended && (
                          <span className="text-xs font-semibold text-primary">Dianjurkan</span>
                        )}
                      </div>
                      <div className="text-muted-foreground text-xs leading-relaxed mb-2">
                        {ex.desc}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            isDemoing ? stopDemo() : startDemo(ex.id)
                          }
                          className="btn-press rounded-md border px-2 py-1 text-xs font-medium"
                        >
                          {isDemoing ? 'Jeda' : 'Putar'}
                        </button>
                        {isDemoing && (
                          <span className="text-xs font-mono text-muted-foreground">
                            {demoSeconds > 0 ? demoSeconds + 's' : 'loop'}
                          </span>
                        )}
                      </div>
                      {isDemoing && (
                        <div className="mt-3 flex justify-center">
                          <svg viewBox="0 0 80 80" className="w-20 h-20">
                            <rect
                              x="38"
                              y="20"
                              width="4"
                              height="40"
                              rx="2"
                              className="fill-muted-foreground"
                            />
                            <g className={cn('ex-demo', animClass)}>
                              <rect x="22" y="58" width="36" height="8" rx="4" className="fill-foreground" />
                              <rect x="30" y="24" width="20" height="12" rx="3" className="fill-primary" />
                            </g>
                          </svg>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
              <p className="mt-3 text-xs text-muted-foreground text-center">
                Catatan: panduan peregangan ini bukan pengganti saran medis profesional.
                Konsultasikan dengan dokter atau terapis tangan untuk perawatan CTS yang sesuai.
              </p>
            </section>
          )}

          {/* Quick Tasks */}
          {activeTab === 'tasks' && (
            <section className="rounded-xl border bg-card p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                  <CheckCircle className="h-4 w-4" /> Quick Tasks
                </h2>
              </div>
              <div className="space-y-2 mb-4">
                {tasks.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Belum ada tugas cepat.</p>
                ) : (
                  tasks.map(task => (
                    <div
                      key={task.id}
                      className="flex items-center justify-between rounded-md border p-2 text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={task.done}
                          onChange={() => toggleTask(task.id)}
                          className="rounded border-accent"
                          aria-label={`Tandai ${task.text} selesai`}
                        />
                        <span
                          className={cn(
                            'text-foreground',
                            task.done ? 'line-through text-muted-foreground' : '',
                          )}
                        >
                          {task.text}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeTask(task.id)}
                        className="text-xs text-destructive hover:underline px-1"
                        aria-label={`Hapus ${task.text}`}
                      >
                        ×
                      </button>
                    </div>
                  ))
                )}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newTask}
                  onChange={e => setNewTask(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') addTask()
                  }}
                  placeholder="Tambah tugas cepat..."
                  className="flex-1 rounded-md border px-3 py-2 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-accent"
                  maxLength={60}
                />
                <button
                  type="button"
                  onClick={addTask}
                  className="rounded-md border px-4 py-2 text-sm bg-primary text-primary-foreground font-medium"
                >
                  Tambah
                </button>
              </div>
            </section>
          )}

          {/* Statistics */}
          {activeTab === 'stats' && (
            <section className="rounded-xl border bg-card p-4">
              <h2 className="text-sm font-medium text-muted-foreground mb-4 flex items-center gap-2">
                <BarChart3 className="h-4 w-4" /> Statistics
              </h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-lg border p-4">
                  <div className="font-mono text-3xl font-bold tabular-nums text-foreground">
                    {userStats.totalSessions}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">Sessions Completed</div>
                </div>
                <div className="rounded-lg border p-4">
                  <div className="font-mono text-3xl font-bold tabular-nums text-foreground">
                    {userStats.completedBreaks}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">Breaks Completed</div>
                </div>
              </div>
              <p className="mt-4 text-xs text-muted-foreground text-center">
                Data disimpan di penyimpanan peramban (localStorage) dan tetap tersimpan meski
                halaman dimuat ulang.
              </p>
            </section>
          )}
        </div>

        <p className="mt-6 text-xs text-muted-foreground text-center">
          FokusKita CTS — Pomodoro ergonomis untuk membantu mengelola gejala Carpal Tunnel
          Syndrome (CTS). Panduan peregangan di atas bukan pengganti saran medis profesional.
          Selalu konsultasikan dengan tenaga medis untuk diagnosis dan perawatan yang tepat.
        </p>
      </div>
    </div>
  )
}
