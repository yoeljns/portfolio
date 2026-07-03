import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { BookOpen } from "lucide-react"

export function Glossary({
  items,
}: {
  items: { term: string; definition: string }[]
}) {
  if (!items?.length) return null
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <BookOpen className="h-4 w-4" /> Glossary
        </CardTitle>
      </CardHeader>
      <CardContent>
        <Accordion type="multiple">
          {items.map((g, i) => (
            <AccordionItem key={i} value={`g-${i}`}>
              <AccordionTrigger className="text-sm">{g.term}</AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground">
                {g.definition}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </CardContent>
    </Card>
  )
}

export function Disclaimers({ items }: { items: string[] }) {
  if (!items?.length) return null
  return (
    <p className="text-xs text-muted-foreground">
      {items.join(" ")}
    </p>
  )
}
