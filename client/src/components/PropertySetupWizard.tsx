import { useMemo, useState } from 'react'
import toast from 'react-hot-toast'
import api from '../lib/api'
import { Button, Card, Input, Select, Textarea, formatINR } from './ui'

const FLAT_TYPES = [
  { value: 'studio', label: 'Studio' },
  { value: '1bhk', label: '1 BHK' },
  { value: '2bhk', label: '2 BHK' },
  { value: '3bhk', label: '3 BHK' },
  { value: '4bhk', label: '4 BHK' },
  { value: 'penthouse', label: 'Penthouse' },
  { value: 'other', label: 'Other' },
] as const

type FlatDraft = {
  key: string
  roomNumber: string
  rentAmount: string
  roomType: string
  amenities: string
}

type FloorDraft = {
  key: string
  name: string
  level: number
  rooms: FlatDraft[]
}

type Props = {
  onClose: () => void
  onCreated: () => void
}

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function flatTypeLabel(type: string) {
  return FLAT_TYPES.find((t) => t.value === type)?.label || type
}

function defaultFlat(n: number, rent: string): FlatDraft {
  return {
    key: uid(),
    roomNumber: String(n).padStart(3, '0'),
    rentAmount: rent,
    roomType: '2bhk',
    amenities: 'Fan, Wardrobe, Kitchen',
  }
}

function defaultFloor(level: number, rent: string): FloorDraft {
  return {
    key: uid(),
    name: level === 0 ? 'Ground Floor' : `Floor ${level}`,
    level,
    rooms: [defaultFlat(level * 100 + 1, rent)],
  }
}

const STEPS = ['Building details', 'Floors & flats', 'Review & create']

export default function PropertySetupWizard({ onClose, onCreated }: Props) {
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    name: '',
    address: '',
    contactPhone: '',
    contactEmail: '',
    description: '',
    facilities: 'Lift, Parking, Power Backup, Security',
    defaultRentAmount: '25000',
    defaultDepositAmount: '50000',
    houseRules: 'Quiet hours 10 PM – 6 AM. Keep common areas clean.',
  })
  const [floors, setFloors] = useState<FloorDraft[]>([
    defaultFloor(0, '25000'),
  ])

  const summary = useMemo(() => {
    const flats = floors.reduce((n, f) => n + f.rooms.length, 0)
    return { floors: floors.length, flats }
  }, [floors])

  function syncRentDefaults(rent: string) {
    setForm((f) => ({ ...f, defaultRentAmount: rent }))
    setFloors((prev) =>
      prev.map((floor) => ({
        ...floor,
        rooms: floor.rooms.map((r) => ({
          ...r,
          rentAmount: r.rentAmount || rent,
        })),
      }))
    )
  }

  function validateStep1() {
    if (!form.name.trim() || !form.address.trim()) {
      toast.error('Building name and address are required')
      return false
    }
    return true
  }

  function validateStep2() {
    if (!floors.length) {
      toast.error('Add at least one floor')
      return false
    }
    for (const floor of floors) {
      if (!floor.name.trim()) {
        toast.error('Every floor needs a name')
        return false
      }
      if (!floor.rooms.length) {
        toast.error(`${floor.name} needs at least one flat`)
        return false
      }
      for (const room of floor.rooms) {
        if (!room.roomNumber.trim()) {
          toast.error(`Enter flat number on ${floor.name}`)
          return false
        }
      }
      const numbers = floor.rooms.map((r) => r.roomNumber.trim())
      if (new Set(numbers).size !== numbers.length) {
        toast.error(`Duplicate flat numbers on ${floor.name}`)
        return false
      }
    }
    return true
  }

  async function createAll() {
    if (!validateStep1() || !validateStep2()) return
    setSaving(true)
    try {
      const { data } = await api.post('/properties/setup', {
        name: form.name.trim(),
        address: form.address.trim(),
        contactPhone: form.contactPhone,
        contactEmail: form.contactEmail,
        description: form.description,
        facilities: form.facilities.split(',').map((s) => s.trim()).filter(Boolean),
        defaultRentAmount: Number(form.defaultRentAmount),
        defaultDepositAmount: Number(form.defaultDepositAmount),
        houseRules: form.houseRules,
        structure: floors.map((f) => ({
          name: f.name.trim(),
          level: f.level,
          rooms: f.rooms.map((r) => ({
            roomNumber: r.roomNumber.trim(),
            rentAmount: Number(r.rentAmount || form.defaultRentAmount),
            roomType: r.roomType || '2bhk',
            amenities: r.amenities.split(',').map((s) => s.trim()).filter(Boolean),
          })),
        })),
      })
      toast.success(
        `Created ${data.data.summary.floors} floors · ${data.data.summary.flats || data.data.summary.rooms} flats`
      )
      onCreated()
      onClose()
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {STEPS.map((label, i) => (
          <div
            key={label}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              i === step
                ? 'bg-primary text-white'
                : i < step
                  ? 'bg-orange-50 text-primary'
                  : 'bg-surface-raised text-neutral'
            }`}
          >
            {i + 1}. {label}
          </div>
        ))}
      </div>

      {step === 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <Input
            label="Building / apartment name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="e.g. Sunrise Apartments — Banjara Hills"
            required
          />
          <Input
            label="Contact phone"
            value={form.contactPhone}
            onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
          />
          <Input
            label="Full address"
            className="md:col-span-2"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            required
          />
          <Input
            label="Contact email"
            value={form.contactEmail}
            onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
          />
          <Input
            label="Facilities (comma separated)"
            value={form.facilities}
            onChange={(e) => setForm({ ...form, facilities: e.target.value })}
          />
          <Input
            label="Default rent / flat (₹)"
            type="number"
            min={0}
            value={form.defaultRentAmount}
            onChange={(e) => syncRentDefaults(e.target.value)}
          />
          <Input
            label="Default security deposit (₹)"
            type="number"
            min={0}
            value={form.defaultDepositAmount}
            onChange={(e) => setForm({ ...form, defaultDepositAmount: e.target.value })}
          />
          <div className="md:col-span-2">
            <Textarea
              label="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <Textarea
              label="House rules"
              value={form.houseRules}
              onChange={(e) => setForm({ ...form, houseRules: e.target.value })}
            />
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <p className="text-sm text-text-secondary">
            Add floors, then flats on each floor. Each flat is one household unit
            (1 BHK, 2 BHK, etc.) with its own rent.
          </p>

          {floors.map((floor, fi) => (
            <Card key={floor.key} className="!bg-background">
              <div className="flex flex-wrap items-end gap-3">
                <Input
                  label="Floor name"
                  value={floor.name}
                  onChange={(e) => {
                    const next = [...floors]
                    next[fi] = { ...floor, name: e.target.value }
                    setFloors(next)
                  }}
                  className="min-w-48 flex-1"
                />
                <Input
                  label="Level (0 = ground)"
                  type="number"
                  value={String(floor.level)}
                  onChange={(e) => {
                    const next = [...floors]
                    next[fi] = { ...floor, level: Number(e.target.value) }
                    setFloors(next)
                  }}
                  className="w-36"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const next = [...floors]
                    const n = floor.rooms.length + 1
                    next[fi] = {
                      ...floor,
                      rooms: [
                        ...floor.rooms,
                        defaultFlat(floor.level * 100 + n, form.defaultRentAmount),
                      ],
                    }
                    setFloors(next)
                  }}
                >
                  Add flat
                </Button>
                {floors.length > 1 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setFloors(floors.filter((_, i) => i !== fi))}
                  >
                    Remove floor
                  </Button>
                )}
              </div>

              <div className="mt-4 space-y-3">
                {floor.rooms.map((room, ri) => (
                  <div
                    key={room.key}
                    className="grid gap-3 rounded-lg border border-border bg-surface p-3 md:grid-cols-5"
                  >
                    <Input
                      label="Flat no."
                      value={room.roomNumber}
                      onChange={(e) => {
                        const next = [...floors]
                        const rooms = [...floor.rooms]
                        rooms[ri] = { ...room, roomNumber: e.target.value }
                        next[fi] = { ...floor, rooms }
                        setFloors(next)
                      }}
                    />
                    <Select
                      label="Type"
                      value={room.roomType}
                      onChange={(e) => {
                        const next = [...floors]
                        const rooms = [...floor.rooms]
                        rooms[ri] = { ...room, roomType: e.target.value }
                        next[fi] = { ...floor, rooms }
                        setFloors(next)
                      }}
                    >
                      {FLAT_TYPES.map((t) => (
                        <option key={t.value} value={t.value}>
                          {t.label}
                        </option>
                      ))}
                    </Select>
                    <Input
                      label="Rent / flat (₹)"
                      type="number"
                      value={room.rentAmount}
                      onChange={(e) => {
                        const next = [...floors]
                        const rooms = [...floor.rooms]
                        rooms[ri] = { ...room, rentAmount: e.target.value }
                        next[fi] = { ...floor, rooms }
                        setFloors(next)
                      }}
                    />
                    <Input
                      label="Amenities"
                      value={room.amenities}
                      onChange={(e) => {
                        const next = [...floors]
                        const rooms = [...floor.rooms]
                        rooms[ri] = { ...room, amenities: e.target.value }
                        next[fi] = { ...floor, rooms }
                        setFloors(next)
                      }}
                    />
                    <div className="flex items-end">
                      {floor.rooms.length > 1 ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="w-full"
                          onClick={() => {
                            const next = [...floors]
                            next[fi] = {
                              ...floor,
                              rooms: floor.rooms.filter((_, i) => i !== ri),
                            }
                            setFloors(next)
                          }}
                        >
                          Remove
                        </Button>
                      ) : (
                        <div className="w-full rounded-lg border border-border bg-background px-3 py-2 text-center text-xs text-neutral">
                          1 household
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ))}

          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              const nextLevel =
                floors.reduce((max, f) => Math.max(max, f.level), -1) + 1
              setFloors([...floors, defaultFloor(nextLevel, form.defaultRentAmount)])
            }}
          >
            Add another floor
          </Button>

          <Card className="!py-3">
            <div className="flex flex-wrap gap-4 text-sm">
              <span>
                <strong>{summary.floors}</strong> floors
              </span>
              <span>
                <strong>{summary.flats}</strong> flats
              </span>
            </div>
          </Card>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <Card className="!bg-background border-l-[2px] border-l-primary">
            <h3 className="font-display text-xl">{form.name || 'Untitled building'}</h3>
            <p className="mt-1 text-sm text-text-secondary">{form.address}</p>
            <p className="mt-2 text-sm">
              Default rent {formatINR(Number(form.defaultRentAmount))} · Deposit{' '}
              {formatINR(Number(form.defaultDepositAmount))}
            </p>
          </Card>

          {floors.map((floor) => (
            <Card key={floor.key}>
              <h4 className="font-semibold">
                {floor.name}{' '}
                <span className="text-xs font-normal text-neutral">(level {floor.level})</span>
              </h4>
              <div className="mt-3 space-y-2">
                {floor.rooms.map((room) => (
                  <div
                    key={room.key}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-sm"
                  >
                    <span>
                      Flat <strong>{room.roomNumber}</strong> · {flatTypeLabel(room.roomType)}
                    </span>
                    <span className="font-semibold">
                      {formatINR(Number(room.rentAmount || form.defaultRentAmount))}/mo
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          ))}

          <Card>
            <div className="text-sm text-text-secondary">
              Creating <strong>{summary.floors}</strong> floors and{' '}
              <strong>{summary.flats}</strong> flats in one go.
            </div>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-4">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <div className="flex gap-2">
          {step > 0 && (
            <Button type="button" variant="secondary" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
          {step < 2 ? (
            <Button
              type="button"
              onClick={() => {
                if (step === 0 && !validateStep1()) return
                if (step === 1 && !validateStep2()) return
                setStep(step + 1)
              }}
            >
              Continue
            </Button>
          ) : (
            <Button type="button" onClick={createAll} disabled={saving}>
              {saving ? 'Creating…' : 'Create building with floors & flats'}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
