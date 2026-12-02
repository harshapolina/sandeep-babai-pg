import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  Building2,
  ChevronRight,
  Layers,
  Plus,
  Search,
  Trash2,
  UserRound,
  Users,
  Wrench,
  X,
} from 'lucide-react'
import api from '../../lib/api'
import {
  Button,
  EmptyState,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
  formatINR,
} from '../../components/ui'
import { useAuth } from '../../lib/auth'

type FlatFilter = 'all' | 'available' | 'occupied' | 'reserved' | 'maintenance'

const FLAT_TYPES = [
  { value: 'studio', label: 'Studio' },
  { value: '1bhk', label: '1 BHK' },
  { value: '2bhk', label: '2 BHK' },
  { value: '3bhk', label: '3 BHK' },
  { value: '4bhk', label: '4 BHK' },
  { value: 'penthouse', label: 'Penthouse' },
  { value: 'other', label: 'Other' },
] as const

const RELATIONS = [
  { value: 'spouse', label: 'Spouse' },
  { value: 'child', label: 'Child' },
  { value: 'parent', label: 'Parent' },
  { value: 'sibling', label: 'Sibling' },
  { value: 'relative', label: 'Relative' },
  { value: 'partner', label: 'Partner' },
  { value: 'other', label: 'Other' },
] as const

function relationLabel(value: string) {
  return RELATIONS.find((r) => r.value === value)?.label || value
}

const STATUS: Record<
  string,
  { label: string; bar: string; soft: string; text: string }
> = {
  available: {
    label: 'Available',
    bar: 'bg-emerald-500',
    soft: 'bg-emerald-50 text-emerald-800 border-emerald-100',
    text: 'text-emerald-700',
  },
  occupied: {
    label: 'Occupied',
    bar: 'bg-sky-500',
    soft: 'bg-sky-50 text-sky-800 border-sky-100',
    text: 'text-sky-700',
  },
  reserved: {
    label: 'Reserved',
    bar: 'bg-amber-500',
    soft: 'bg-amber-50 text-amber-900 border-amber-100',
    text: 'text-amber-700',
  },
  maintenance: {
    label: 'Maintenance',
    bar: 'bg-rose-400',
    soft: 'bg-rose-50 text-rose-800 border-rose-100',
    text: 'text-rose-700',
  },
}

function flatTypeLabel(type: string) {
  const found = FLAT_TYPES.find((t) => t.value === type)
  if (found) return found.label
  // Legacy PG types
  const legacy: Record<string, string> = {
    single: 'Studio',
    double: '1 BHK',
    triple: '2 BHK',
    quad: '3 BHK',
    dorm: 'Other',
  }
  return legacy[type] || type
}

function unitOf(room: any) {
  return (room.beds || [])[0] || null
}

export default function RoomsPage() {
  const { isAdmin } = useAuth()
  const [params, setParams] = useSearchParams()
  const [properties, setProperties] = useState<any[]>([])
  const [floors, setFloors] = useState<any[]>([])
  const [rooms, setRooms] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [propertyId, setPropertyId] = useState(params.get('propertyId') || '')
  const [q, setQ] = useState('')
  const [qDebounced, setQDebounced] = useState('')
  const [flatFilter, setFlatFilter] = useState<FlatFilter>('all')
  const [activeFloor, setActiveFloor] = useState<string>('all')
  const [createOpen, setCreateOpen] = useState(false)
  const [floorOpen, setFloorOpen] = useState(false)
  const [assignOpen, setAssignOpen] = useState(false)
  const [occupiedOpen, setOccupiedOpen] = useState(false)
  const [transferOpen, setTransferOpen] = useState(false)
  const [householdOpen, setHouseholdOpen] = useState(false)
  const [selectedBed, setSelectedBed] = useState<any>(null)
  const [selectedRoom, setSelectedRoom] = useState<any>(null)
  const [tenants, setTenants] = useState<any[]>([])
  const [transferBedId, setTransferBedId] = useState('')
  const [detail, setDetail] = useState<any>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [householdForm, setHouseholdForm] = useState({
    fullName: '',
    phone: '',
    relation: 'spouse',
    notes: '',
  })
  const initialLoad = useRef(true)
  const [unitPrices, setUnitPrices] = useState<Record<string, number>>({
    studio: 12000,
    '1bhk': 18000,
    '2bhk': 25000,
    '3bhk': 35000,
    '4bhk': 45000,
    penthouse: 60000,
    other: 20000,
  })
  const [form, setForm] = useState({
    floorId: '',
    roomNumber: '',
    rentAmount: '25000',
    roomType: '2bhk',
    description: '',
    amenities: 'Fan, Wardrobe, Kitchen',
  })
  const [floorForm, setFloorForm] = useState({ name: '', level: '0' })
  const [assignForm, setAssignForm] = useState({
    tenantId: '',
    moveInDate: '',
    rentAmount: '',
  })

  function rentForType(roomType: string) {
    const type = String(roomType || '').toLowerCase()
    if (unitPrices[type] != null) return unitPrices[type]
    return unitPrices['2bhk'] ?? unitPrices.other ?? 25000
  }

  const flatCounts = useMemo(() => {
    const units = rooms.map((r) => unitOf(r)).filter(Boolean)
    return {
      all: units.length,
      available: units.filter((b: any) => b.status === 'available').length,
      occupied: units.filter((b: any) => b.status === 'occupied').length,
      reserved: units.filter((b: any) => b.status === 'reserved').length,
      maintenance: units.filter((b: any) => b.status === 'maintenance').length,
    }
  }, [rooms])

  const visibleRooms = useMemo(() => {
    return rooms.filter((r) => {
      if (activeFloor !== 'all' && r.floor?._id !== activeFloor) return false
      if (flatFilter === 'all') return true
      const unit = unitOf(r)
      return unit?.status === flatFilter
    })
  }, [rooms, activeFloor, flatFilter])

  const roomsByFloor = useMemo(() => {
    const map: Record<string, any[]> = {}
    visibleRooms.forEach((r) => {
      const key = r.floor?._id || 'unknown'
      if (!map[key]) map[key] = []
      map[key].push(r)
    })
    return map
  }, [visibleRooms])

  useEffect(() => {
    const t = window.setTimeout(() => setQDebounced(q.trim()), 320)
    return () => window.clearTimeout(t)
  }, [q])

  async function loadProperties() {
    const { data } = await api.get('/properties')
    setProperties(data.data || [])
    if (!propertyId && data.data?.[0]?._id) {
      setPropertyId(data.data[0]._id)
    }
  }

  const loadRooms = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!propertyId) return
      const silent = opts?.silent || !initialLoad.current
      if (silent) setRefreshing(true)
      else setLoading(true)
      try {
        const [{ data: roomData }, { data: floorData }] = await Promise.all([
          api.get('/rooms', { params: { propertyId, q: qDebounced || undefined } }),
          api.get(`/properties/${propertyId}/floors`),
        ])
        setRooms(roomData.data || [])
        setFloors(floorData.data || [])
        initialLoad.current = false
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [propertyId, qDebounced]
  )

  useEffect(() => {
    loadProperties().catch((e) => toast.error(e.message))
    api
      .get('/settings')
      .then((r) => {
        const prices =
          r.data.data?.settings?.unitPrices || r.data.data?.settings?.sharingPrices
        if (prices) {
          setUnitPrices((prev) => ({ ...prev, ...prices }))
          setForm((f) => ({
            ...f,
            rentAmount: String(prices[f.roomType] ?? prices['2bhk'] ?? f.rentAmount),
          }))
        }
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!propertyId) return
    setParams({ propertyId }, { replace: true })
    initialLoad.current = true
    loadRooms({ silent: false }).catch((e) => toast.error(e.message))
  }, [propertyId])

  useEffect(() => {
    if (!propertyId || initialLoad.current) return
    loadRooms({ silent: true }).catch((e) => toast.error(e.message))
  }, [qDebounced])

  async function refreshQuiet() {
    await loadRooms({ silent: true })
    if (detail?._id) {
      const { data } = await api.get(`/rooms/${detail._id}`)
      setDetail(data.data)
    }
  }

  async function createFloor(e: FormEvent) {
    e.preventDefault()
    try {
      await api.post(`/properties/${propertyId}/floors`, {
        name: floorForm.name,
        level: Number(floorForm.level),
      })
      toast.success('Floor added')
      setFloorOpen(false)
      setFloorForm({ name: '', level: '0' })
      await refreshQuiet()
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  async function createFlat(e: FormEvent) {
    e.preventDefault()
    try {
      await api.post('/rooms', {
        propertyId,
        floorId: form.floorId,
        roomNumber: form.roomNumber,
        capacity: 1,
        rentAmount: Number(form.rentAmount),
        roomType: form.roomType,
        description: form.description,
        amenities: form.amenities.split(',').map((s) => s.trim()).filter(Boolean),
      })
      toast.success(`Flat ${form.roomNumber} created`)
      setCreateOpen(false)
      await refreshQuiet()
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  async function openAssign(bed: any, room: any) {
    setSelectedBed(bed)
    setSelectedRoom(room)
    const { data } = await api.get('/tenants', {
      params: { propertyId, status: 'pending', limit: 50 },
    })
    const activeRes = await api.get('/tenants', { params: { limit: 50 } })
    setTenants([...(data.data || []), ...(activeRes.data.data || [])])
    setAssignForm({
      tenantId: '',
      moveInDate: new Date().toISOString().slice(0, 10),
      rentAmount: String(bed.rentAmount || room.rentAmount || ''),
    })
    setAssignOpen(true)
  }

  function onFlatClick(room: any) {
    if (!isAdmin) {
      openRoomDetail(room._id)
      return
    }
    const bed = unitOf(room)
    if (!bed) {
      toast.error('This flat has no occupancy slot')
      return
    }
    setSelectedBed(bed)
    setSelectedRoom(room)
    if (bed.status === 'available') {
      openAssign(bed, room)
      return
    }
    if (bed.status === 'occupied') {
      setOccupiedOpen(true)
      return
    }
    if (bed.status === 'reserved' || bed.status === 'maintenance') {
      setBedStatus(bed._id, 'available')
    }
  }

  async function assignTenant(e: FormEvent) {
    e.preventDefault()
    try {
      await api.post(`/tenants/${assignForm.tenantId}/assign`, {
        bedId: selectedBed._id,
        moveInDate: assignForm.moveInDate,
        rentAmount: Number(assignForm.rentAmount),
      })
      toast.success('Tenant assigned to flat')
      setAssignOpen(false)
      await refreshQuiet()
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  async function checkoutOccupied() {
    const tenantId = selectedBed?.currentTenant?._id || selectedBed?.currentTenant
    if (!tenantId) {
      toast.error('No tenant found on this flat')
      return
    }
    if (!window.confirm(`Check out ${selectedBed?.currentTenant?.fullName || 'tenant'}?`)) return
    try {
      await api.post(`/tenants/${tenantId}/checkout`)
      toast.success('Tenant checked out — flat is available')
      setOccupiedOpen(false)
      await refreshQuiet()
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  function openTransfer() {
    setTransferBedId('')
    setOccupiedOpen(false)
    setTransferOpen(true)
  }

  async function transferTenant(e: FormEvent) {
    e.preventDefault()
    const tenantId = selectedBed?.currentTenant?._id || selectedBed?.currentTenant
    if (!tenantId || !transferBedId) return
    try {
      await api.post(`/tenants/${tenantId}/transfer`, {
        bedId: transferBedId,
        moveInDate: new Date().toISOString(),
        rentAmount: selectedBed?.rentAmount || selectedRoom?.rentAmount,
      })
      toast.success('Tenant transferred')
      setTransferOpen(false)
      await refreshQuiet()
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  async function setBedStatus(bedId: string, status: string) {
    try {
      await api.patch(`/rooms/beds/${bedId}/status`, { status })
      toast.success(`Marked ${status}`)
      await refreshQuiet()
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  const availableFlatsForTransfer = useMemo(() => {
    return rooms
      .map((r) => {
        const bed = unitOf(r)
        if (!bed || bed.status !== 'available' || bed._id === selectedBed?._id) return null
        return { ...bed, roomNumber: r.roomNumber, roomType: r.roomType }
      })
      .filter(Boolean) as any[]
  }, [rooms, selectedBed])

  async function openRoomDetail(id: string) {
    setDetailLoading(true)
    try {
      const { data } = await api.get(`/rooms/${id}`)
      setDetail(data.data)
    } catch (err: any) {
      toast.error(err.message)
    } finally {
      setDetailLoading(false)
    }
  }

  function openAddHousehold(room: any) {
    setSelectedRoom(room)
    setHouseholdForm({ fullName: '', phone: '', relation: 'spouse', notes: '' })
    setHouseholdOpen(true)
  }

  async function addHouseholdMember(e: FormEvent) {
    e.preventDefault()
    if (!selectedRoom?._id) return
    try {
      await api.post(`/household/rooms/${selectedRoom._id}`, {
        fullName: householdForm.fullName.trim(),
        phone: householdForm.phone.trim(),
        relation: householdForm.relation,
        notes: householdForm.notes.trim(),
      })
      toast.success('Resident added to flat')
      setHouseholdOpen(false)
      await refreshQuiet()
      if (detail?._id === selectedRoom._id) {
        await openRoomDetail(selectedRoom._id)
      }
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  async function removeHouseholdMember(memberId: string, roomId?: string) {
    if (!window.confirm('Remove this resident from the flat?')) return
    try {
      await api.delete(`/household/${memberId}`)
      toast.success('Resident removed')
      await refreshQuiet()
      const id = roomId || detail?._id || selectedRoom?._id
      if (id) {
        setSelectedRoom((prev: any) => {
          if (!prev || prev._id !== id) return prev
          return {
            ...prev,
            household: (prev.household || []).filter((m: any) => m._id !== memberId),
            householdCount: Math.max(0, (prev.householdCount || 1) - 1),
          }
        })
        if (detail?._id === id) {
          await openRoomDetail(id)
        }
      }
    } catch (err: any) {
      toast.error(err.message)
    }
  }

  const selectedProperty = properties.find((p) => p._id === propertyId)
  const occupancyPct =
    flatCounts.all > 0 ? Math.round((flatCounts.occupied / flatCounts.all) * 100) : 0
  const detailUnit = detail ? unitOf(detail) : null
  const detailStatus = detailUnit ? STATUS[detailUnit.status] || STATUS.available : null

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral">
            Operations
          </p>
          <h1 className="font-display text-[30px] leading-none tracking-tight text-text-primary">
            Flats
          </h1>
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {refreshing && (
            <span className="text-xs text-neutral animate-pulse">Updating…</span>
          )}
          <Select
            value={propertyId}
            onChange={(e) => setPropertyId(e.target.value)}
            className="min-w-48 !py-2"
          >
            {properties.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </Select>
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral"
            />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Flat #"
              className="h-10 w-28 rounded-lg border border-border bg-white/80 pl-8 pr-3 text-sm outline-none transition focus:border-primary"
            />
          </div>
          {isAdmin && (
            <>
              <Button size="sm" variant="secondary" onClick={() => setFloorOpen(true)}>
                <Layers size={14} />
                Floor
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setForm((f) => ({
                    ...f,
                    floorId: floors[0]?._id || '',
                    rentAmount: String(
                      rentForType(f.roomType) ||
                        selectedProperty?.defaultRentAmount ||
                        25000
                    ),
                  }))
                  setCreateOpen(true)
                }}
              >
                <Plus size={14} />
                Flat
              </Button>
            </>
          )}
        </div>
      </div>

      {!loading && (
        <div className="mb-5 overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-white via-[#FFFCFA] to-stone-50">
          <div className="flex flex-wrap items-center gap-4 px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Building2 size={18} />
              </div>
              <div>
                <div className="text-xs text-text-secondary">Occupancy</div>
                <div className="text-lg font-semibold tabular-nums leading-none text-text-primary">
                  {occupancyPct}%
                  <span className="ml-1.5 text-xs font-normal text-neutral">
                    {flatCounts.occupied}/{flatCounts.all} flats
                  </span>
                </div>
              </div>
            </div>

            <div className="hidden h-8 w-px bg-border sm:block" />

            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'available', label: 'Free' },
                  { key: 'occupied', label: 'Taken' },
                  { key: 'reserved', label: 'Held' },
                  { key: 'maintenance', label: 'Maint.' },
                ] as const
              ).map((f) => {
                const active = flatFilter === f.key
                const count = flatCounts[f.key]
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setFlatFilter(f.key)}
                    className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
                      active
                        ? 'bg-text-primary text-white'
                        : 'bg-white/70 text-text-secondary ring-1 ring-border hover:text-text-primary'
                    }`}
                  >
                    {f.label}
                    <span
                      className={`tabular-nums ${
                        active ? 'text-white/70' : 'text-neutral'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="flex h-1.5 w-full overflow-hidden bg-stone-100">
            {flatCounts.all > 0 && (
              <>
                <div
                  className="bg-sky-500 transition-all"
                  style={{ width: `${(flatCounts.occupied / flatCounts.all) * 100}%` }}
                />
                <div
                  className="bg-amber-400 transition-all"
                  style={{ width: `${(flatCounts.reserved / flatCounts.all) * 100}%` }}
                />
                <div
                  className="bg-rose-400 transition-all"
                  style={{ width: `${(flatCounts.maintenance / flatCounts.all) * 100}%` }}
                />
                <div
                  className="bg-emerald-400 transition-all"
                  style={{ width: `${(flatCounts.available / flatCounts.all) * 100}%` }}
                />
              </>
            )}
          </div>
        </div>
      )}

      {!loading && floors.length > 0 && (
        <div className="mb-4 flex gap-1 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setActiveFloor('all')}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
              activeFloor === 'all'
                ? 'bg-white text-text-primary shadow-sm ring-1 ring-border'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            All floors
          </button>
          {floors.map((floor) => (
            <button
              key={floor._id}
              type="button"
              onClick={() => setActiveFloor(floor._id)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${
                activeFloor === floor._id
                  ? 'bg-white text-text-primary shadow-sm ring-1 ring-border'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {floor.name}
            </button>
          ))}
        </div>
      )}

      {loading ? (
        <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[168px] rounded-2xl" />
          ))}
        </div>
      ) : !rooms.length ? (
        <EmptyState
          title="No flats yet"
          description="Add a floor and flat, or set up the full building from Properties."
        />
      ) : visibleRooms.length === 0 ? (
        <EmptyState
          title="Nothing matches"
          description="Try another floor or status filter."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                setFlatFilter('all')
                setActiveFloor('all')
              }}
            >
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="space-y-7">
          {(activeFloor === 'all' ? floors : floors.filter((f) => f._id === activeFloor)).map(
            (floor) => {
              const floorRooms = roomsByFloor[floor._id] || []
              if (!floorRooms.length) return null
              return (
                <section key={floor._id}>
                  <div className="mb-3 flex items-baseline gap-2">
                    <h2 className="text-[13px] font-semibold tracking-wide text-text-primary">
                      {floor.name}
                    </h2>
                    <span className="text-xs text-neutral">{floorRooms.length} flats</span>
                    <div className="h-px flex-1 bg-border/80" />
                  </div>

                  <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {floorRooms.map((room) => {
                      const unit = unitOf(room)
                      const st = STATUS[unit?.status || 'available'] || STATUS.available
                      const tenantName = unit?.currentTenant?.fullName
                      const household = room.household || []
                      const peopleCount =
                        (tenantName ? 1 : 0) + (room.householdCount ?? household.length)

                      return (
                        <article
                          key={room._id}
                          className="group flex flex-col rounded-2xl border border-border bg-white transition hover:border-primary/35 hover:shadow-[0_8px_24px_-12px_rgba(28,25,23,0.18)]"
                        >
                          <button
                            type="button"
                            onClick={() => openRoomDetail(room._id)}
                            className="flex w-full items-start justify-between gap-2 px-3.5 pt-3.5 text-left"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[15px] font-semibold text-text-primary">
                                  Flat {room.roomNumber}
                                </span>
                                <ChevronRight
                                  size={14}
                                  className="text-neutral opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100"
                                />
                              </div>
                              <div className="mt-0.5 flex items-center gap-2 text-[11px] text-text-secondary">
                                <span>{flatTypeLabel(room.roomType)}</span>
                                <span className="text-border">·</span>
                                <span className="tabular-nums">
                                  {formatINR(room.rentAmount)}/mo
                                </span>
                                {peopleCount > 0 && (
                                  <>
                                    <span className="text-border">·</span>
                                    <span className="inline-flex items-center gap-1">
                                      <Users size={11} />
                                      {peopleCount}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </button>

                          <div className="mx-3.5 mt-3">
                            <button
                              type="button"
                              onClick={() => onFlatClick(room)}
                              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition hover:brightness-[0.98] ${st.soft}`}
                            >
                              <span className={`h-2 w-2 shrink-0 rounded-full ${st.bar}`} />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-semibold">
                                  {tenantName || st.label}
                                </div>
                                <div className={`mt-0.5 text-[11px] ${st.text}`}>
                                  {tenantName
                                    ? household.length
                                      ? `Primary · +${household.length} resident${household.length > 1 ? 's' : ''}`
                                      : 'Primary tenant'
                                    : 'Tap to manage'}
                                </div>
                              </div>
                              {unit?.status === 'occupied' ? (
                                <UserRound size={16} className="shrink-0 opacity-70" />
                              ) : unit?.status === 'maintenance' ? (
                                <Wrench size={16} className="shrink-0 opacity-70" />
                              ) : null}
                            </button>
                          </div>

                          <div className="px-3.5 pb-3.5 pt-2 text-[11px] text-neutral">
                            {(room.amenities || []).slice(0, 3).join(' · ') || 'No amenities listed'}
                          </div>
                        </article>
                      )
                    })}
                  </div>
                </section>
              )
            }
          )}
        </div>
      )}

      {(detail || detailLoading) && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <button
            type="button"
            aria-label="Close"
            className="absolute inset-0 bg-stone-900/30 backdrop-blur-[3px] transition"
            onClick={() => setDetail(null)}
          />
          <aside className="relative flex h-full w-full max-w-[420px] flex-col border-l border-border bg-[#FFFCFA] shadow-[-24px_0_48px_-24px_rgba(28,25,23,0.25)]">
            <div className="relative overflow-hidden border-b border-border bg-white px-5 pb-4 pt-5">
              <div className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-primary/5" />
              <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral">
                    {detail?.floor?.name || 'Flat details'}
                  </p>
                  <h3 className="mt-1 font-display text-[28px] leading-none tracking-tight text-text-primary">
                    {detail ? `Flat ${detail.roomNumber}` : 'Loading…'}
                  </h3>
                  {detail && (
                    <p className="mt-1.5 text-sm text-text-secondary">
                      {flatTypeLabel(detail.roomType)} · {formatINR(detail.rentAmount)}/mo
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setDetail(null)}
                  className="rounded-xl border border-border bg-white p-2 text-neutral transition hover:border-primary/30 hover:text-text-primary"
                >
                  <X size={16} />
                </button>
              </div>

              {detail && detailStatus && (
                <div className="relative mt-4">
                  <button
                    type="button"
                    disabled={!isAdmin}
                    onClick={() => {
                      if (!detailUnit) return
                      setDetail(null)
                      onFlatClick(detail)
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left ${detailStatus.soft}`}
                  >
                    <span className={`h-2 w-2 rounded-full ${detailStatus.bar}`} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">
                        {detailUnit?.currentTenant?.fullName || detailStatus.label}
                      </div>
                      <div className={`text-[11px] ${detailStatus.text}`}>
                        {isAdmin ? 'Tap to assign, transfer, or check out' : detailStatus.label}
                      </div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {detailLoading && !detail ? (
                <div className="space-y-3">
                  <Skeleton className="h-16 rounded-xl" />
                  <Skeleton className="h-24 rounded-xl" />
                  <Skeleton className="h-32 rounded-xl" />
                </div>
              ) : detail ? (
                <div className="space-y-6">
                  {detail.description && (
                    <p className="text-sm leading-relaxed text-text-secondary">
                      {detail.description}
                    </p>
                  )}

                  {(detail.amenities || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {(detail.amenities || []).map((a: string) => (
                        <span
                          key={a}
                          className="rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-text-secondary ring-1 ring-border"
                        >
                          {a}
                        </span>
                      ))}
                    </div>
                  )}

                  {(detail.primaryTenant || detailUnit?.currentTenant || (detail.household || []).length > 0) && (
                    <div>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold text-text-primary">Who lives here</h4>
                        {isAdmin && (detail.primaryTenant || detailUnit?.currentTenant) && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => openAddHousehold(detail)}
                          >
                            <Plus size={14} />
                            Add
                          </Button>
                        )}
                      </div>
                      <div className="space-y-2">
                        {(detail.primaryTenant || detailUnit?.currentTenant) && (
                          <div className="rounded-2xl border border-border bg-white px-3.5 py-3 text-sm">
                            <div className="font-semibold text-text-primary">
                              {(detail.primaryTenant || detailUnit?.currentTenant)?.fullName}
                            </div>
                            <div className="mt-0.5 text-xs text-text-secondary">
                              Primary tenant · pays rent
                              {(detail.primaryTenant || detailUnit?.currentTenant)?.phone
                                ? ` · ${(detail.primaryTenant || detailUnit?.currentTenant).phone}`
                                : ''}
                            </div>
                          </div>
                        )}
                        {(detail.household || []).map((m: any) => (
                          <div
                            key={m._id}
                            className="flex items-start gap-2 rounded-2xl border border-border bg-white px-3.5 py-3 text-sm"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-semibold text-text-primary">{m.fullName}</div>
                              <div className="mt-0.5 text-xs text-text-secondary">
                                {relationLabel(m.relation)}
                                {m.phone ? ` · ${m.phone}` : ''}
                              </div>
                            </div>
                            {isAdmin && (
                              <button
                                type="button"
                                title="Remove resident"
                                onClick={() => removeHouseholdMember(m._id, detail._id)}
                                className="rounded-lg p-2 text-neutral transition hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </div>
                        ))}
                        {!detail.primaryTenant &&
                          !detailUnit?.currentTenant &&
                          !(detail.household || []).length && (
                            <p className="rounded-2xl border border-dashed border-border px-3 py-6 text-center text-sm text-text-secondary">
                              No one assigned yet.
                            </p>
                          )}
                      </div>
                    </div>
                  )}

                  <div>
                    <h4 className="mb-3 text-sm font-semibold text-text-primary">
                      Occupancy history
                    </h4>
                    <div className="space-y-2">
                      {(detail.history || []).map((h: any) => (
                        <div
                          key={h._id}
                          className="rounded-2xl border border-border bg-white px-3.5 py-3 text-sm"
                        >
                          <div className="font-semibold text-text-primary">
                            {h.tenant?.fullName}
                          </div>
                          <div className="mt-0.5 text-xs text-text-secondary">
                            {new Date(h.moveInDate).toLocaleDateString('en-IN')}
                            {h.moveOutDate
                              ? ` → ${new Date(h.moveOutDate).toLocaleDateString('en-IN')}`
                              : ' · active'}
                          </div>
                        </div>
                      ))}
                      {!detail.history?.length && (
                        <p className="rounded-2xl border border-dashed border-border px-3 py-6 text-center text-sm text-text-secondary">
                          No history yet.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </aside>
        </div>
      )}

      <Modal open={floorOpen} onClose={() => setFloorOpen(false)} title="Add floor">
        <form className="space-y-4" onSubmit={createFloor}>
          <Input
            label="Name"
            value={floorForm.name}
            onChange={(e) => setFloorForm({ ...floorForm, name: e.target.value })}
            required
          />
          <Input
            label="Level (0 = ground)"
            type="number"
            value={floorForm.level}
            onChange={(e) => setFloorForm({ ...floorForm, level: e.target.value })}
            required
          />
          <Button type="submit" className="w-full">
            Create floor
          </Button>
        </form>
      </Modal>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add flat" wide>
        <form className="grid gap-4 md:grid-cols-2" onSubmit={createFlat}>
          <Select
            label="Floor"
            value={form.floorId}
            onChange={(e) => setForm({ ...form, floorId: e.target.value })}
            required
          >
            <option value="">Select floor</option>
            {floors.map((f) => (
              <option key={f._id} value={f._id}>
                {f.name}
              </option>
            ))}
          </Select>
          <Input
            label="Flat number"
            value={form.roomNumber}
            onChange={(e) => setForm({ ...form, roomNumber: e.target.value })}
            required
          />
          <Select
            label="Type"
            value={form.roomType}
            onChange={(e) => {
              const roomType = e.target.value
              setForm({
                ...form,
                roomType,
                rentAmount: String(rentForType(roomType)),
              })
            }}
          >
            {FLAT_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
          <Input
            label="Rent / flat (from Settings → Flat pricing)"
            type="number"
            value={form.rentAmount}
            onChange={(e) => setForm({ ...form, rentAmount: e.target.value })}
            required
          />
          <Input
            label="Amenities"
            value={form.amenities}
            onChange={(e) => setForm({ ...form, amenities: e.target.value })}
          />
          <div className="md:col-span-2">
            <Textarea
              label="Description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="md:col-span-2">
            <Button type="submit" className="w-full">
              Create flat
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={occupiedOpen} onClose={() => setOccupiedOpen(false)} title="Occupied flat">
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-stone-50 px-3 py-3 text-sm">
            <div className="font-semibold text-text-primary">
              Flat {selectedRoom?.roomNumber}
            </div>
            <div className="mt-1 text-text-secondary">
              Primary: {selectedBed?.currentTenant?.fullName || 'Unknown'}
            </div>
            {selectedBed?.currentTenant?.phone && (
              <div className="text-text-secondary">{selectedBed.currentTenant.phone}</div>
            )}
          </div>

          {(selectedRoom?.household || []).length > 0 && (
            <div className="space-y-2">
              <div className="text-sm font-semibold text-text-primary">Also living here</div>
              {(selectedRoom.household || []).map((m: any) => (
                <div
                  key={m._id}
                  className="flex items-center justify-between rounded-lg border border-border bg-white px-3 py-2 text-sm"
                >
                  <div>
                    <div className="font-semibold">{m.fullName}</div>
                    <div className="text-xs text-text-secondary">{relationLabel(m.relation)}</div>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => removeHouseholdMember(m._id, selectedRoom._id)}
                      className="rounded-lg p-1.5 text-neutral hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {isAdmin && (
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => {
                setOccupiedOpen(false)
                openAddHousehold(selectedRoom)
              }}
            >
              <Plus size={14} />
              Add household member
            </Button>
          )}

          <p className="text-sm text-text-secondary">
            Transfer or check out the primary tenant. Checkout also clears co-residents.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" className="flex-1" onClick={openTransfer}>
              Transfer
            </Button>
            <Button type="button" variant="secondary" className="flex-1" onClick={checkoutOccupied}>
              Check out
            </Button>
          </div>
          <Button type="button" variant="ghost" className="w-full" onClick={() => setOccupiedOpen(false)}>
            Cancel
          </Button>
        </div>
      </Modal>

      <Modal open={householdOpen} onClose={() => setHouseholdOpen(false)} title="Add household member">
        <form className="space-y-4" onSubmit={addHouseholdMember}>
          <p className="text-sm text-text-secondary">
            Co-resident on Flat {selectedRoom?.roomNumber}. They won&apos;t get a login or rent bill —
            only the primary tenant does.
          </p>
          <Input
            label="Full name"
            value={householdForm.fullName}
            onChange={(e) => setHouseholdForm({ ...householdForm, fullName: e.target.value })}
            required
          />
          <Input
            label="Phone (optional)"
            value={householdForm.phone}
            onChange={(e) => setHouseholdForm({ ...householdForm, phone: e.target.value })}
          />
          <Select
            label="Relation"
            value={householdForm.relation}
            onChange={(e) => setHouseholdForm({ ...householdForm, relation: e.target.value })}
          >
            {RELATIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </Select>
          <Textarea
            label="Notes (optional)"
            value={householdForm.notes}
            onChange={(e) => setHouseholdForm({ ...householdForm, notes: e.target.value })}
          />
          <Button type="submit" className="w-full">
            Add to flat
          </Button>
        </form>
      </Modal>

      <Modal open={transferOpen} onClose={() => setTransferOpen(false)} title="Transfer tenant">
        <form className="space-y-4" onSubmit={transferTenant}>
          <p className="text-sm text-text-secondary">
            Move {selectedBed?.currentTenant?.fullName} from Flat {selectedRoom?.roomNumber}
          </p>
          <div>
            <div className="mb-1.5 text-sm font-semibold text-text-primary">New available flat</div>
            {availableFlatsForTransfer.length ? (
              <div className="max-h-52 overflow-y-auto rounded-lg border border-border bg-white">
                {availableFlatsForTransfer.map((b, i) => {
                  const active = transferBedId === b._id
                  return (
                    <button
                      key={b._id}
                      type="button"
                      onClick={() => setTransferBedId(b._id)}
                      className={`flex w-full items-center px-3 py-2.5 text-left text-sm transition ${
                        i > 0 ? 'border-t border-border' : ''
                      } ${
                        active
                          ? 'bg-stone-900 font-semibold text-white'
                          : 'text-text-primary hover:bg-stone-50'
                      }`}
                    >
                      Flat {b.roomNumber} · {flatTypeLabel(b.roomType)}
                    </button>
                  )
                })}
              </div>
            ) : (
              <p className="text-sm text-error">No available flats to transfer into.</p>
            )}
          </div>
          <Button type="submit" className="w-full" disabled={!transferBedId}>
            Transfer
          </Button>
        </form>
      </Modal>

      <Modal open={assignOpen} onClose={() => setAssignOpen(false)} title="Assign tenant">
        <form className="space-y-4" onSubmit={assignTenant}>
          <p className="text-sm text-text-secondary">
            Flat {selectedRoom?.roomNumber} · {flatTypeLabel(selectedRoom?.roomType || '')}
          </p>
          <Select
            label="Tenant"
            value={assignForm.tenantId}
            onChange={(e) => setAssignForm({ ...assignForm, tenantId: e.target.value })}
            required
          >
            <option value="">Select tenant</option>
            {tenants.map((t) => (
              <option key={t._id} value={t._id}>
                {t.fullName} ({t.status})
              </option>
            ))}
          </Select>
          <Input
            label="Move-in date"
            type="date"
            value={assignForm.moveInDate}
            onChange={(e) => setAssignForm({ ...assignForm, moveInDate: e.target.value })}
            required
          />
          <Input
            label="Agreed rent"
            type="number"
            value={assignForm.rentAmount}
            onChange={(e) => setAssignForm({ ...assignForm, rentAmount: e.target.value })}
            required
          />
          <Button type="submit" className="w-full">
            Assign flat
          </Button>
        </form>
      </Modal>
    </div>
  )
}
