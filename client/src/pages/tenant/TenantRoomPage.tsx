import { useEffect, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../../lib/api'
import { Badge, Card, EmptyState, Skeleton } from '../../components/ui'

const RELATION_LABELS: Record<string, string> = {
  spouse: 'Spouse',
  child: 'Child',
  parent: 'Parent',
  sibling: 'Sibling',
  relative: 'Relative',
  partner: 'Partner',
  other: 'Other',
}

export default function TenantRoomPage() {
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .get('/tenant-portal/room')
      .then((r) => setData(r.data.data))
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <Skeleton className="h-64" />
  if (!data?.assignment) {
    return (
      <EmptyState
        title="No flat assigned yet"
        description="Once admin assigns your flat, details will appear here."
      />
    )
  }

  const { assignment, property, household = [], primaryTenant } = data

  return (
    <div className="space-y-4">
      <Card className="!bg-background">
        <h1 className="font-display text-3xl">My flat</h1>
        <p className="mt-2 text-sm text-text-secondary">{property?.name}</p>
        <p className="text-sm text-text-secondary">{property?.address}</p>
      </Card>

      <Card>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <div className="text-xs text-neutral">Floor</div>
            <div className="font-semibold">{assignment.floor?.name}</div>
          </div>
          <div>
            <div className="text-xs text-neutral">Flat</div>
            <div className="font-semibold">
              {assignment.room?.roomNumber || assignment.bed?.label || '—'}
            </div>
          </div>
          <div>
            <div className="text-xs text-neutral">Type</div>
            <div className="font-semibold uppercase">{assignment.room?.roomType}</div>
          </div>
        </div>
      </Card>

      <Card>
        <h2 className="font-display text-xl">Who lives here</h2>
        <div className="mt-3 space-y-2">
          <div className="rounded-xl border border-border bg-surface px-3 py-3 text-sm">
            <div className="font-semibold text-text-primary">
              {primaryTenant?.fullName || 'You'}
            </div>
            <div className="mt-0.5 text-xs text-text-secondary">Primary tenant · pays rent</div>
          </div>
          {household.map((m: any) => (
            <div
              key={m._id}
              className="rounded-xl border border-border bg-surface px-3 py-3 text-sm"
            >
              <div className="font-semibold text-text-primary">{m.fullName}</div>
              <div className="mt-0.5 text-xs text-text-secondary">
                {RELATION_LABELS[m.relation] || m.relation}
                {m.phone ? ` · ${m.phone}` : ''}
              </div>
            </div>
          ))}
          {!household.length && (
            <p className="text-sm text-text-secondary">
              No other household members listed yet. Ask admin to add them.
            </p>
          )}
        </div>
      </Card>

      <Card>
        <h2 className="font-display text-xl">Flat amenities</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {(assignment.room?.amenities || []).map((a: string) => (
            <Badge key={a}>{a}</Badge>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="font-display text-xl">Shared facilities</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {(property?.facilities || []).map((f: string) => (
            <Badge key={f} tone="accent">{f}</Badge>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="font-display text-xl">House rules</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm text-text-secondary">
          {property?.houseRules || 'Follow quiet hours and keep common areas clean.'}
        </p>
      </Card>

      <Card>
        <h2 className="font-display text-xl">Property contact</h2>
        <p className="mt-2 text-sm text-text-secondary">
          {property?.contactPhone || '—'}
          <br />
          {property?.contactEmail || ''}
        </p>
      </Card>
    </div>
  )
}
