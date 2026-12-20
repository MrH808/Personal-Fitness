import type { ReactNode } from 'react'

export function Modal({ children, onClose, small }: { children: ReactNode; onClose: () => void; small?: boolean }) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className={`modal${small ? ' small' : ''}`} onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  )
}
