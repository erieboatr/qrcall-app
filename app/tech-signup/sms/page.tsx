import { notFound } from 'next/navigation'
import { getPlant, DEMO_PLANT_ID } from '@/lib/plants'
import SignupForm from './signup-form'

export const instant = false

export default async function TechSignupSmsPage({
  searchParams,
}: {
  searchParams: Promise<{ plant?: string | string[] }>
}) {
  const params = await searchParams
  const plantParam = params.plant
  const requested = (Array.isArray(plantParam) ? plantParam[0] : plantParam) || DEMO_PLANT_ID

  // Use the plant's real id (right capitalization; `demo` -> QRcall) so a
  // technician is never saved under a plant name that does not exist.
  const record = await getPlant(requested)
  if (!record) notFound()

  return (
    <main>
      <SignupForm plantId={record.id} />
    </main>
  )
}
