import type { ReactElement } from 'react'

/*
 * What a grant of roles alone over many records draws, the same for who
 * may delete chosen records together (0174) and who may create records
 * from a file (0186): each is `{ roles }`, every role one its operation
 * grants, as `bulk-fit.ts` checks both. Who may change chosen records
 * names fields too, and draws its own (policy-bulk-change.tsx).
 */

interface RoleBoxesProps {
  /** The roles the operation grants, in its order: a box for each. */
  holders: readonly string[]
  /** The roles the grant names. */
  granted: readonly string[]
  /** The start of each box's id. */
  id: string
  /** The id of the note every box is read with. */
  note: string
  /** What is said where the operation grants nobody and the grant names nobody either. */
  nobody: string
  /** Under a role the grant names that the operation does not grant: why the server refuses it, as its policy check says too. */
  refused: (role: string) => string
  onRoles: (roles: string[]) => void
}

/**
 * A box for each role the operation grants, in its order, unticked unless
 * the grant names it, then one for each role the grant names besides,
 * ticked and described by why the server refuses it, so it can be
 * unticked; or, with neither, why there is none yet. A tick or an untick
 * writes the roles ticked in the order the boxes are drawn.
 */
export function RoleBoxes({ holders, granted, id, note, nobody, refused, onRoles }: RoleBoxesProps): ReactElement {
  const roles = [...holders, ...granted.filter((role) => !holders.includes(role))]
  if (roles.length === 0) return <p className="none">{nobody}</p>
  const toggled = (role: string, on: boolean): string[] => roles.filter((each) => (each === role ? on : granted.includes(each)))
  return (
    <>
      {roles.map((role, index) => {
        const box = `${id}-${String(index)}`
        const why = holders.includes(role) ? null : `${box}-refused`
        return (
          <div className="choice" key={role}>
            <div className="check">
              <input
                type="checkbox"
                id={box}
                checked={granted.includes(role)}
                aria-describedby={why === null ? note : `${why} ${note}`}
                onChange={(event) => onRoles(toggled(role, event.target.checked))}
              />
              <label htmlFor={box}>{role}</label>
            </div>
            {why === null ? null : (
              <p className="hint" id={why}>
                {refused(role)}
              </p>
            )}
          </div>
        )
      })}
    </>
  )
}

/**
 * A grant on a form that cannot offer it -- left from a generation that
 * offered it, or imported -- which the server refuses whatever roles it
 * names: listed, since no box is drawn to untick, with a Remove that takes
 * that grant alone. `said` is the notice's sentence and its name; `what`
 * finishes the Remove's name.
 */
export function StrayGrant({ id, said, what, onRemove }: { id: string; said: string; what: string; onRemove: () => void }): ReactElement {
  return (
    <div className="notice" role="note" aria-labelledby={id}>
      <p id={id}>{said}</p>
      <button type="button" className="button" onClick={onRemove}>
        Remove <span className="visually-hidden">{what}</span>
      </button>
    </div>
  )
}
