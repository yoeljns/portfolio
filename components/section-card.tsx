import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ExplainButton } from "./explain-button"

/** Standard report section: title + explain-simpler + content. */
export function SectionCard({
  title,
  explainText,
  children,
  className,
}: {
  title: string
  explainText?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <Card className={className}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle className="text-base">{title}</CardTitle>
        {explainText && <ExplainButton text={explainText} context={title} />}
      </CardHeader>
      <CardContent className="space-y-3 text-sm leading-relaxed">{children}</CardContent>
    </Card>
  )
}
