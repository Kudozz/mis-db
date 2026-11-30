// frontend/src/pages/workshop/Bays.jsx — live bay board
import { useState } from 'react'
import * as api from '../../api.js'
import { useFetch } from '../../hooks.js'
import { PageHeader, Select, State } from '../../shared/ui.jsx'
import { fmtDateTime } from '../../format.js'

export default function Bays() {
  const [branchId, setBranchId] = useState('')
  const branches = useFetch(api.getVehicleFilters, []).data?.branches ?? []
  const bays = useFetch(() => api.getWorkshops({ branchId }), [branchId], { pollMs: 8000 })
  const jobs = useFetch(() => api.listJobs({ status: 'Ongoing', branchId, limit: 100 }), [branchId], { pollMs: 8000 })

  const jobByBay = Object.fromEntries((jobs.data?.rows ?? []).map(j => [`${j.bayBranchId}-${j.workshop}-${j.bay}`, j]))
  const groups = {}
  ;(bays.data ?? []).forEach(b => { (groups[`${b.branchId}-${b.workshop}`] ??= []).push(b) })

  return (
    <>
      <PageHeader title="Service Bays" subtitle="Live availability, refreshed every few seconds">
        <Select label="Branch" value={branchId} onChange={setBranchId} options={branches.map(b => ({ value: b.id, label: b.name }))} />
      </PageHeader>
      <State loading={bays.loading} error={bays.error} isEmpty={!bays.data?.length} emptyText="No bays found.">
        {Object.entries(groups).map(([key, list]) => {
          const free = list.filter(b => b.availability === 'Available').length
          const branch = branches.find(b => b.id === list[0].branchId)?.name ?? `Branch ${list[0].branchId}`
          return (
            <div className="card" key={key}>
              <h2>{branch} · Workshop {list[0].workshop}</h2>
              <p className="muted">{free} of {list.length} bays free · capacity {list[0].totalCapacity}</p>
              <div className="bays">
                {list.map(b => {
                  const isFree = b.availability === 'Available'
                  const job = jobByBay[`${b.branchId}-${b.workshop}-${b.bay}`]
                  return (
                    <div key={b.bay} className={`bay ${isFree ? 'bay--free' : job?.overdue === 'Yes' ? 'bay--late' : 'bay--busy'}`}>
                      <b>Bay {b.bay}</b>
                      {isFree ? <span>Free</span> : job ? (
                        <>
                          <span>Job #{job.id} · {job.type}</span>
                          <span className="muted">{job.vin}</span>
                          <span className={job.overdue === 'Yes' ? 'low' : 'muted'}>Due {fmtDateTime(job.dueDate)}</span>
                        </>
                      ) : <span>Occupied</span>}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </State>
    </>
  )
}