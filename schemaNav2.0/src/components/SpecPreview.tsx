import { memo, useMemo } from 'react'
import SwaggerUI from 'swagger-ui-react'
import 'swagger-ui-react/swagger-ui.css'
import {
  createOperationIdPointerPlugin,
  type JumpToOperation,
} from '../lib/swagger-plugins'
import styles from './SpecPreview.module.css'

type Props = {
  spec: object | null
  onJumpToOperation: JumpToOperation
}

function SpecPreviewInner({ spec, onJumpToOperation }: Props) {
  const plugins = useMemo(
    () => [createOperationIdPointerPlugin(onJumpToOperation)],
    [onJumpToOperation],
  )

  if (!spec) {
    return (
      <div className={styles.empty}>
        Fix the document to see the live preview.
      </div>
    )
  }

  return (
    <div className={styles.preview}>
      <SwaggerUI
        spec={spec}
        docExpansion="list"
        defaultModelsExpandDepth={1}
        tryItOutEnabled={false}
        supportedSubmitMethods={[]}
        plugins={plugins}
      />
    </div>
  )
}

export const SpecPreview = memo(SpecPreviewInner)
