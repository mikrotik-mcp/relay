import type { EdgeProps } from "@xyflow/react"
import {
  BaseEdge,
  getBezierPath,
  getSimpleBezierPath,
} from "@xyflow/react"

const Temporary = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
}: EdgeProps) => {
  const [edgePath] = getSimpleBezierPath({
    sourcePosition,
    sourceX,
    sourceY,
    targetPosition,
    targetX,
    targetY,
  })

  return (
    <BaseEdge
      className="stroke-ring stroke-1"
      id={id}
      path={edgePath}
      style={{
        strokeDasharray: "5, 5",
      }}
    />
  )
}

const Animated = ({ id, markerEnd, style, ...connection }: EdgeProps) => {
  const [edgePath] = getBezierPath(connection)

  return (
    <>
      <BaseEdge id={id} markerEnd={markerEnd} path={edgePath} style={style} />
      <circle fill="var(--primary)" r="4">
        <animateMotion dur="2s" path={edgePath} repeatCount="indefinite" />
      </circle>
    </>
  )
}

export const Edge = {
  Animated,
  Temporary,
}
