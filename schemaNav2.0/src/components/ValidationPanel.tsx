import styles from './ValidationPanel.module.css'

type Props = {
  ok: boolean
  errors: string[]
  parsing: boolean
}

export function ValidationPanel({ ok, errors, parsing }: Props) {
  if (parsing || ok || errors.length === 0) return null

  return (
    <div className={styles.panel}>
      <strong className={styles.heading}>Validation</strong>
      <ul>
        {errors.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ul>
    </div>
  )
}
