import styles from './Toolbar.module.css'

type Props = {
  statusMessage: string | null
}

export function Toolbar({ statusMessage }: Props) {
  return (
    <header className={styles.toolbar}>
      <div className={styles.brand}>
        <span className={styles.mark}>schemaNav2.0</span>
      </div>

      <div className={styles.status} title={statusMessage ?? undefined}>
        {statusMessage}
      </div>

      <div className={styles.credit}>
        Made with Love <span className={styles.heart}>❤️</span> by ~ KT
      </div>
    </header>
  )
}
