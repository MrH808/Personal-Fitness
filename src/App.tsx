import { HashRouter, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { IconChart, IconDumbbell, IconHistory, IconList, IconSettings } from './components/Icons'
import { useActiveWorkout } from './lib/hooks'
import { onRestTapped } from './lib/notify'
import { restTimer, useRestTimer } from './lib/restTimer'
import { fmtClock, workoutDuration } from './lib/stats'
import ActiveWorkout from './pages/ActiveWorkout'
import ExerciseDetail from './pages/ExerciseDetail'
import Exercises from './pages/Exercises'
import History from './pages/History'
import Progress from './pages/Progress'
import RoutineEdit from './pages/RoutineEdit'
import SettingsPage from './pages/Settings'
import WorkoutDetail from './pages/WorkoutDetail'
import WorkoutHome from './pages/WorkoutHome'
import { useEffect, useRef, useState } from 'react'

function FloatingBars() {
  const rest = useRestTimer()
  const active = useActiveWorkout()
  const loc = useLocation()
  const nav = useNavigate()
  const [, force] = useState(0)
  const navRef = useRef(nav)
  navRef.current = nav
  useEffect(() => onRestTapped(() => navRef.current('/workout', { state: { focus: Date.now() } })), [])
  useEffect(() => { const t = setInterval(() => force((x) => x + 1), 1000); return () => clearInterval(t) }, [])

  if (rest.endsAt) {
    const left = (rest.endsAt - Date.now()) / 1000
    return (
      <div className="floating">
        <div className="rest-bar">
          <div className="row between">
            <button className="round-btn" style={{ width: 48 }} onClick={() => restTimer.add(-15)}>-15</button>
            <button className="week-btn" aria-label="Go to current exercise" onClick={() => active && nav('/workout', { state: { focus: Date.now() } })}><div className="tiny muted">Rest</div><div style={{ fontSize: '1.6rem', fontWeight: 700, letterSpacing: '-0.03em' }}>{fmtClock(left)}</div></button>
            <button className="round-btn" style={{ width: 48 }} onClick={() => restTimer.add(15)}>+15</button>
            <button className="primary" onClick={() => restTimer.skip()}>Skip</button>
          </div>
          <div className="rest-progress" onClick={() => active && nav('/workout', { state: { focus: Date.now() } })}><div style={{ width: `${Math.max(0, Math.min(100, (left / rest.total) * 100))}%` }} /></div>
        </div>
      </div>
    )
  }
  if (active && loc.pathname !== '/workout') {
    return (
      <div className="floating">
        <div className="resume-bar" onClick={() => nav('/workout')} style={{ cursor: 'pointer' }}>
          <div><div style={{ fontWeight: 700 }}>{active.name}</div><div className="small">{fmtClock(workoutDuration(active))}{active.pausedAt ? ' · paused' : ''} · tap to open</div></div>
          <span className="icon-circle" style={{ background: '#0b0b0e', color: 'var(--text)', borderColor: '#0b0b0e' }}>›</span>
        </div>
      </div>
    )
  }
  return null
}

export default function App() {
  return (
    <HashRouter>
      <div className="status-strip" />
      <div className="app">
        <Routes>
          <Route path="/" element={<WorkoutHome />} />
          <Route path="/workout" element={<ActiveWorkout />} />
          <Route path="/routines/:id" element={<RoutineEdit />} />
          <Route path="/history" element={<History />} />
          <Route path="/history/:id" element={<WorkoutDetail />} />
          <Route path="/exercises" element={<Exercises />} />
          <Route path="/exercises/:id" element={<ExerciseDetail />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Routes>
      </div>
      <FloatingBars />
      <nav className="nav">
        <div className="nav-inner">
          <NavLink to="/" end aria-label="Workout" title="Workout"><IconDumbbell /><span className="lbl">Workout</span></NavLink>
          <NavLink to="/history" aria-label="History" title="History"><IconHistory /><span className="lbl">History</span></NavLink>
          <NavLink to="/exercises" aria-label="Exercises" title="Exercises"><IconList /><span className="lbl">Exercises</span></NavLink>
          <NavLink to="/progress" aria-label="Progress" title="Progress"><IconChart /><span className="lbl">Progress</span></NavLink>
          <NavLink to="/settings" aria-label="Settings" title="Settings"><IconSettings /><span className="lbl">Settings</span></NavLink>
        </div>
      </nav>
    </HashRouter>
  )
}
