'use client'

import React, { useState, useMemo, useRef, useCallback } from 'react'
import { ClearanceSection, ClearanceItem, ClearanceItemAttachment } from '@/types'
import Button from '@/components/ui/Button'
import Badge from '@/components/ui/Badge'
import ObjectionChat from '@/components/clearance/ObjectionChat'
import { useAuth } from '@/lib/auth-context'

interface ItemRow extends ClearanceItem {
  localComments: string
  localDeductibleDescription: string
  localDeductibleAmount: string
  localAttachments: ClearanceItemAttachment[]
  originalComments: string
}

interface SectionActionFormProps {
  section: ClearanceSection
  clearanceId: string
  clearanceStatus: string
  showDeductibles: boolean
  isPayrollManager?: boolean
  isSubjectEmployee?: boolean
  onActionComplete: () => void
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// ---------------------------------------------------------------------------
// Attachment panel for a single item
// ---------------------------------------------------------------------------
interface ItemAttachmentPanelProps {
  item: ItemRow
  clearanceId: string
  clearanceStatus: string
  canUploadAttachment: boolean
  onAttachmentAdded: (itemId: string, attachment: ClearanceItemAttachment) => void
  onAttachmentDeleted: (itemId: string, attachmentId: string) => void
}

function ItemAttachmentPanel({
  item,
  clearanceId,
  clearanceStatus,
  canUploadAttachment,
  onAttachmentAdded,
  onAttachmentDeleted,
}: ItemAttachmentPanelProps) {
  const { token, user } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const isCompleted = clearanceStatus === 'COMPLETED'
  const canUpload = !isCompleted && canUploadAttachment

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''
    setUploading(true)
    setUploadError(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch(
        `/api/clearance/${clearanceId}/items/${item.id}/attachments`,
        { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: formData }
      )
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Upload failed')
      onAttachmentAdded(item.id, data as ClearanceItemAttachment)
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  const handleDelete = async (attachmentId: string) => {
    setDeletingId(attachmentId)
    try {
      const res = await fetch(`/api/clearance/${clearanceId}/attachments/${attachmentId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error ?? 'Delete failed')
      }
      onAttachmentDeleted(item.id, attachmentId)
    } catch (err: unknown) {
      setUploadError(err instanceof Error ? err.message : 'Delete failed')
    } finally {
      setDeletingId(null)
    }
  }

  const handleView = async (attachmentId: string) => {
    try {
      const res = await fetch(`/api/clearance/${clearanceId}/attachments/${attachmentId}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) throw new Error('Failed to load file')
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      window.open(url, '_blank')
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    } catch {
      alert('Could not open file. Please try again.')
    }
  }

  const canDeleteAttachment = (att: ClearanceItemAttachment) =>
    !isCompleted && (att.uploaded_by_id === user?.id || user?.roles.includes('SUPER_ADMIN'))

  return (
    <div className="px-4 py-3 bg-gray-50 border-t border-gray-100">
      {item.localAttachments.length > 0 ? (
        <ul className="space-y-1.5 mb-3">
          {item.localAttachments.map((att) => (
            <li
              key={att.id}
              className="flex items-center gap-2 text-xs text-gray-700 bg-white border border-gray-200 rounded-lg px-3 py-2"
            >
              {att.mime_type === 'application/pdf' ? (
                <svg className="w-4 h-4 text-red-500 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M4 4a2 2 0 012-2h4.586A2 2 0 0112 2.586L15.414 6A2 2 0 0116 7.414V16a2 2 0 01-2 2H6a2 2 0 01-2-2V4z" clipRule="evenodd" />
                </svg>
              ) : (
                <svg className="w-4 h-4 text-blue-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
              )}
              <span className="flex-1 truncate font-medium">{att.original_name}</span>
              <span className="text-gray-400 shrink-0">{formatBytes(att.file_size)}</span>
              {att.uploaded_by && (
                <span className="text-gray-400 shrink-0 hidden sm:inline">{att.uploaded_by.full_name}</span>
              )}
              <button
                type="button"
                onClick={() => handleView(att.id)}
                className="text-indigo-600 hover:text-indigo-800 shrink-0 transition-colors"
                title="View"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
              </button>
              {canDeleteAttachment(att) && (
                <button
                  type="button"
                  onClick={() => handleDelete(att.id)}
                  disabled={deletingId === att.id}
                  className="text-red-400 hover:text-red-600 shrink-0 transition-colors disabled:opacity-50"
                  title="Delete"
                >
                  {deletingId === att.id ? (
                    <svg className="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  )}
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        !canUpload && <p className="text-xs text-gray-400 italic mb-2">No attachments.</p>
      )}

      {canUpload && (
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/gif,image/webp,application/pdf"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-dashed border-indigo-300 text-indigo-600 hover:bg-indigo-50 transition-colors disabled:opacity-50"
          >
            {uploading ? (
              <>
                <svg className="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                Uploading…
              </>
            ) : (
              <>
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                </svg>
                Add attachment
              </>
            )}
          </button>
          <span className="text-xs text-gray-400">JPEG · PNG · GIF · WebP · PDF — max 10 MB</span>
        </div>
      )}

      {uploadError && <p className="mt-2 text-xs text-red-600">{uploadError}</p>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main form
// ---------------------------------------------------------------------------
export default function SectionActionForm({
  section,
  clearanceId,
  clearanceStatus,
  showDeductibles,
  isPayrollManager = false,
  isSubjectEmployee = false,
  onActionComplete,
}: SectionActionFormProps) {
  const { token, user } = useAuth()

  const [items, setItems] = useState<ItemRow[]>(
    (section.items ?? []).map((item) => ({
      ...item,
      localComments: item.comments ?? '',
      originalComments: item.comments ?? '',
      localDeductibleDescription: item.deductible_description ?? '',
      localDeductibleAmount: item.deductible_amount ?? '',
      localAttachments: item.attachments ?? [],
    }))
  )
  const [expandedAttachments, setExpandedAttachments] = useState<Set<string>>(new Set())
  const [itemSubmitting, setItemSubmitting] = useState<Record<string, string | null>>({})
  const [savingDeductible, setSavingDeductible] = useState<string | null>(null)
  const [savingComment, setSavingComment] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [holdToast, setHoldToast] = useState<string | null>(null) // item description shown briefly after hold
  const holdToastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [objectingItem, setObjectingItem] = useState<string | null>(null) // itemId being objected
  const [objectionComment, setObjectionComment] = useState<Record<string, string>>({})
  const [submittingObjection, setSubmittingObjection] = useState<string | null>(null)

  const showHoldToast = useCallback((description: string) => {
    if (holdToastTimer.current) clearTimeout(holdToastTimer.current)
    setHoldToast(description)
    holdToastTimer.current = setTimeout(() => setHoldToast(null), 2500)
  }, [])

  const isCompleted = clearanceStatus === 'COMPLETED'
  const isApproved = section.status === 'APPROVED'
  const isDenied = section.status === 'DENIED'
  const isLocked = section.status === 'LOCKED'
  const isObjectedSection = section.status === 'OBJECTED'
  const isReadOnly = isApproved || isDenied || isLocked || isCompleted

  const isDeptApproverUser = user?.roles.some((r) => r.startsWith('DEPT_APPROVER_')) ?? false

  const visibleItems = useMemo(() => {
    if (!user) return items
    if (user.roles.includes('SUPER_ADMIN')) return items
    // PM-only (no dept approver role): see all items for objection workflow
    if (user.roles.includes('PAYROLL_MANAGER') && !isDeptApproverUser) return items
    if (user.roles.includes('HRBP')) return items
    if (isReadOnly) return items
    const hasItemLevelAssignments = items.some(
      (item) => (item.assigned_approvers?.length ?? 0) > 0
    )
    if (!hasItemLevelAssignments) return items
    return items.filter((item) =>
      item.assigned_approvers?.some((a) => a.id === user.id)
    )
  }, [items, user, isReadOnly, isDeptApproverUser])

  // Whether the current user can perform approve/hold actions on items
  const canPerformActions = useMemo(() => {
    if (!user) return false
    if (isReadOnly) return false
    if (isSubjectEmployee) return false
    if (user.roles.includes('SUPER_ADMIN')) return true
    if (user.roles.includes('HRBP') && !isDeptApproverUser) return false
    // PM with no dept approver role: cannot approve dept items UNLESS server says they can_act
    // (handles e.g. a LINE_MANAGER who also has PAYROLL_MANAGER role for a different company)
    if (user.roles.includes('PAYROLL_MANAGER') && !isDeptApproverUser && !section.can_act) return false
    return true
  }, [user, isReadOnly, isSubjectEmployee, isDeptApproverUser, section.can_act])

  // Can a specific item be acted on by this user?
  const canActOnItem = (item: ItemRow): boolean => {
    if (!canPerformActions) return false
    if (item.status !== 'PENDING' && item.status !== 'HOLD') return false
    if (!user) return false
    if (user.roles.includes('SUPER_ADMIN')) return true
    if ((item.assigned_approvers?.length ?? 0) > 0) {
      return item.assigned_approvers!.some((a) => a.id === user.id)
    }
    return true
  }

  const updateItemComments = (id: string, comments: string) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, localComments: comments } : item)))
  }

  const updateDeductibleDesc = (id: string, val: string) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, localDeductibleDescription: val } : item)))
  }

  const updateDeductibleAmount = (id: string, val: string) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, localDeductibleAmount: val } : item)))
  }

  const handleAttachmentAdded = (itemId: string, attachment: ClearanceItemAttachment) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, localAttachments: [...item.localAttachments, attachment] }
          : item
      )
    )
  }

  const handleAttachmentDeleted = (itemId: string, attachmentId: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, localAttachments: item.localAttachments.filter((a) => a.id !== attachmentId) }
          : item
      )
    )
  }

  const toggleAttachments = (itemId: string) => {
    setExpandedAttachments((prev) => {
      const next = new Set(prev)
      if (next.has(itemId)) next.delete(itemId)
      else next.add(itemId)
      return next
    })
  }

  const saveDeductible = async (itemId: string) => {
    if (!token) return
    const item = items.find((i) => i.id === itemId)
    if (!item) return
    setSavingDeductible(itemId)
    try {
      const res = await fetch(`/api/clearance/${clearanceId}/items/${itemId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          deductible_description: item.localDeductibleDescription || null,
          deductible_amount: item.localDeductibleAmount !== '' ? item.localDeductibleAmount : null,
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error ?? 'Save failed')
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save deductible')
    } finally {
      setSavingDeductible(null)
    }
  }

  const canEditDeductible = (item: ItemRow): boolean => {
    if (isCompleted) return false
    if (!user) return false
    if (user.roles.includes('SUPER_ADMIN')) return true
    // PM can edit deductibles on objected items during the objection period
    if (isPayrollManager && item.status === 'OBJECTED') return true
    if (
      (item.assigned_approvers?.length ?? 0) > 0 &&
      item.assigned_approvers!.some((a) => a.id === user.id)
    ) return true
    if (!(item.assigned_approvers?.length) && section.approver_id === user.id) return true
    // Allow the item's own approver to edit deductibles during objection
    if (isObjectedSection && (item as any).approver_id === user.id) return true
    return false
  }

  // Submit approve or hold for a single item
  const submitItemAction = async (itemId: string, itemAction: 'APPROVE' | 'HOLD') => {
    if (!token) return
    const item = items.find((i) => i.id === itemId)
    if (!item) return

    setItemSubmitting((prev) => ({ ...prev, [itemId]: itemAction }))
    setError(null)

    try {
      const res = await fetch(`/api/clearance/${clearanceId}/sections/${section.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'APPROVE',
          items: [{
            id: itemId,
            item_key: item.item_key,
            status: itemAction === 'APPROVE' ? 'APPROVED' : 'HOLD',
            comments: item.localComments,
            deductible_description: item.localDeductibleDescription || null,
            deductible_amount: item.localDeductibleAmount !== '' ? item.localDeductibleAmount : null,
          }],
        }),
      })

      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.message ?? 'Action failed')
      }

      const responseSection = await res.json()

      setItems((prev) =>
        prev.map((i) =>
          i.id === itemId
            ? { ...i, status: itemAction === 'APPROVE' ? 'APPROVED' : 'HOLD', originalComments: i.localComments }
            : i
        )
      )

      if (itemAction === 'HOLD') {
        showHoldToast(item.description)
      }

      // Section fully approved — trigger parent refresh
      if (responseSection?.status === 'APPROVED') {
        onActionComplete()
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setItemSubmitting((prev) => ({ ...prev, [itemId]: null }))
    }
  }

  // Save just the comment on a HOLD or APPROVED item without changing its status
  const saveItemComment = async (itemId: string) => {
    if (!token) return
    const item = items.find((i) => i.id === itemId)
    if (!item) return
    setSavingComment(itemId)
    setError(null)
    try {
      const res = await fetch(`/api/clearance/${clearanceId}/sections/${section.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          action: 'SAVE_COMMENT',
          items: [{ id: itemId, item_key: item.item_key, comments: item.localComments }],
        }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.message ?? 'Failed to save comment')
      }
      setItems((prev) =>
        prev.map((i) => (i.id === itemId ? { ...i, originalComments: i.localComments } : i))
      )
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save comment')
    } finally {
      setSavingComment(null)
    }
  }

  const raiseObjection = async (itemId: string) => {
    if (!token) return
    const comment = objectionComment[itemId]?.trim()
    if (!comment) return
    setSubmittingObjection(itemId)
    setError(null)
    try {
      const res = await fetch(`/api/clearance/${clearanceId}/items/${itemId}/object`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ comment }),
      })
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error ?? 'Failed to raise objection')
      }
      setObjectingItem(null)
      setObjectionComment((prev) => ({ ...prev, [itemId]: '' }))
      onActionComplete()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to raise objection')
    } finally {
      setSubmittingObjection(null)
    }
  }

  const hasItemAssignments = items.some((i) => (i.assigned_approvers?.length ?? 0) > 0)
  const showDeductibleCol = showDeductibles || items.some((i) => i.show_deductibles)

  return (
    <div className="space-y-4">
      {/* Objected section banner */}
      {isObjectedSection && (
        <div className="rounded-lg px-4 py-3 text-sm border bg-orange-50 text-orange-800 border-orange-200">
          <div className="flex items-center gap-2 font-medium">
            <svg className="w-4 h-4 text-orange-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
            <span>{section.note ?? 'Payroll Manager has raised an objection on an item in this section'}</span>
          </div>
          <p className="mt-1 text-xs text-orange-600">Discuss and resolve via the objection thread below. Sign-off is paused until resolved.</p>
        </div>
      )}

      {/* Status info banner */}
      {isReadOnly && (
        <div
          className={[
            'rounded-lg px-4 py-3 text-sm border',
            isApproved
              ? 'bg-green-50 text-green-800 border-green-200'
              : isDenied
              ? 'bg-red-50 text-red-800 border-red-200'
              : isCompleted
              ? 'bg-green-50 text-green-800 border-green-200'
              : 'bg-gray-50 text-gray-600 border-gray-200',
          ].join(' ')}
        >
          <div className="flex items-center gap-2 font-medium">
            <Badge status={isCompleted ? 'COMPLETED' : section.status} />
            <span>
              {isApproved && `Approved by ${section.approver_name ?? 'approver'}`}
              {isDenied && `Denied by ${section.approver_name ?? 'approver'}`}
              {isLocked && 'Waiting for previous sections to be completed'}
              {isCompleted && !isApproved && !isDenied && 'Clearance has been completed'}
            </span>
          </div>
          {section.note && (
            <p className="mt-1.5 text-xs opacity-80 italic">&ldquo;{section.note}&rdquo;</p>
          )}
        </div>
      )}

      {/* Assigned approver info */}
      {(() => {
        const displayApprovers = (section as any).display_approvers as { id: string; name: string }[] | undefined
        const names = displayApprovers && displayApprovers.length > 0
          ? displayApprovers.map((a) => a.name).join(', ')
          : section.approver_name
        if (!names || isReadOnly) return null
        return (
          <div className="flex items-center gap-2 text-xs text-gray-500 bg-gray-50 rounded-lg px-3 py-2 border border-gray-100">
            <svg className="w-4 h-4 text-indigo-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
            </svg>
            Assigned to <span className="font-medium text-gray-700">{names}</span>
          </div>
        )
      })()}

      {/* Hold success toast */}
      {holdToast && (
        <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-4 py-2 text-sm text-amber-800">
          <svg className="w-4 h-4 shrink-0 text-amber-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6" />
          </svg>
          <span><span className="font-medium">{holdToast}</span> — held, comment saved</span>
        </div>
      )}

      {/* Items table */}
      {visibleItems.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-gray-200">
          <table className="w-full text-sm table-fixed">
            <thead className="bg-gray-50">
              <tr className="border-b border-gray-100">
                <th className={`px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide ${showDeductibleCol ? 'w-[16%]' : 'w-[20%]'}`}>
                  Checklist Item
                </th>
                <th className={`px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide ${showDeductibleCol ? 'w-[16%]' : 'w-[22%]'}`}>
                  Comments
                </th>
                {showDeductibleCol && (
                  <>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-[14%]">
                      Deductible Desc.
                    </th>
                    <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-[10%]">
                      Amt (PKR)
                    </th>
                  </>
                )}
                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-[9%]">
                  Status
                </th>
                <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-[7%]">
                  Files
                </th>
                {!isReadOnly && canPerformActions && (
                  <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-[14%]">
                    Action
                  </th>
                )}
                {isPayrollManager && (isApproved || isObjectedSection) && (
                  <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-[12%]">
                    Objection
                  </th>
                )}
                {hasItemAssignments && (
                  <th className="px-3 py-2 text-left text-xs font-semibold text-gray-500 uppercase tracking-wide w-[9%]">
                    Assigned
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 bg-white">
              {visibleItems.map((item) => {
                const editDeductible = canEditDeductible(item)
                const showItemDeductibles = showDeductibleCol && (showDeductibles || item.show_deductibles)
                const actable = canActOnItem(item)
                const submittingThis = itemSubmitting[item.id]
                const isDirtyComment = item.localComments !== item.originalComments

                return (
                  <React.Fragment key={item.id}>
                    <tr
                      className={
                        item.status === 'APPROVED'
                          ? 'bg-green-50/40'
                          : item.status === 'HOLD'
                          ? 'bg-amber-50/40'
                          : item.status === 'NA'
                          ? 'bg-gray-50/60'
                          : ''
                      }
                    >
                      {/* Description */}
                      <td className="px-3 py-2.5 text-gray-800 align-top font-medium text-xs">
                        {item.description}
                      </td>

                      {/* Comments */}
                      <td className="px-3 py-2.5 align-top">
                        {isCompleted || isDenied || isLocked || item.status === 'NA' || !canPerformActions ? (
                          <span className="text-gray-600 text-xs">{item.localComments || '—'}</span>
                        ) : (
                          <div>
                            <input
                              type="text"
                              value={item.localComments}
                              onChange={(e) => updateItemComments(item.id, e.target.value)}
                              placeholder="Add comments..."
                              className="w-full rounded border border-gray-200 px-2 py-1 text-xs text-gray-800 focus:border-indigo-400 focus:ring-1 focus:ring-indigo-200 outline-none"
                            />
                            <button
                              type="button"
                              disabled={savingComment === item.id || !isDirtyComment}
                              onClick={() => saveItemComment(item.id)}
                              className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              {savingComment === item.id ? (
                                <svg className="w-2.5 h-2.5 animate-spin" fill="none" viewBox="0 0 24 24">
                                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                                </svg>
                              ) : (
                                <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                              )}
                              Save Comment
                            </button>
                          </div>
                        )}
                      </td>

                      {/* Deductible fields */}
                      {showDeductibleCol && (
                        <>
                          <td className="px-3 py-2.5 align-top">
                            {showItemDeductibles ? (
                              editDeductible && !isCompleted ? (
                                <input
                                  type="text"
                                  value={item.localDeductibleDescription}
                                  onChange={(e) => updateDeductibleDesc(item.id, e.target.value)}
                                  onBlur={() => (isApproved || isObjectedSection) && saveDeductible(item.id)}
                                  placeholder="e.g. Notice period"
                                  className="w-full rounded border border-gray-200 px-2 py-1 text-xs text-gray-800 focus:border-purple-400 focus:ring-1 focus:ring-purple-200 outline-none"
                                />
                              ) : (
                                <span className="text-gray-600 text-xs">{item.localDeductibleDescription || '—'}</span>
                              )
                            ) : (
                              <span className="text-gray-300 text-xs">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            {showItemDeductibles ? (
                              editDeductible && !isCompleted ? (
                                <div className="flex items-center gap-1">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={item.localDeductibleAmount}
                                    onChange={(e) => updateDeductibleAmount(item.id, e.target.value)}
                                    onBlur={() => (isApproved || isObjectedSection) && saveDeductible(item.id)}
                                    placeholder="0.00"
                                    className="w-full rounded border border-gray-200 px-2 py-1 text-xs text-gray-800 focus:border-purple-400 focus:ring-1 focus:ring-purple-200 outline-none"
                                  />
                                  {savingDeductible === item.id && (
                                    <svg className="w-3.5 h-3.5 animate-spin text-purple-500" fill="none" viewBox="0 0 24 24">
                                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                                    </svg>
                                  )}
                                </div>
                              ) : (
                                <span className="text-gray-600 text-xs">
                                  {item.localDeductibleAmount ? `PKR ${Number(item.localDeductibleAmount).toLocaleString()}` : '—'}
                                </span>
                              )
                            ) : (
                              <span className="text-gray-300 text-xs">—</span>
                            )}
                          </td>
                        </>
                      )}

                      {/* Status */}
                      <td className="px-3 py-2.5 align-top">
                        <Badge status={item.status} />
                      </td>

                      {/* Attachments toggle */}
                      <td className="px-3 py-2.5 align-top">
                        <button
                          type="button"
                          onClick={() => toggleAttachments(item.id)}
                          className={[
                            'inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium border transition-colors',
                            expandedAttachments.has(item.id)
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : 'bg-white text-gray-500 border-gray-200 hover:border-gray-400',
                          ].join(' ')}
                        >
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                          </svg>
                          {item.localAttachments.length > 0 ? `${item.localAttachments.length}` : '+'}
                        </button>
                      </td>

                      {/* Per-item action buttons */}
                      {!isReadOnly && canPerformActions && (
                        <td className="px-3 py-2.5 align-top">
                          {actable ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!!submittingThis}
                                onClick={() => submitItemAction(item.id, 'APPROVE')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-green-600 text-white hover:bg-green-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {submittingThis === 'APPROVE' ? (
                                  <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                                  </svg>
                                ) : (
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                  </svg>
                                )}
                                Approve
                              </button>
                              {/* Hold saves comment without changing item status — item stays Pending */}
                              <button
                                type="button"
                                disabled={!!submittingThis}
                                onClick={() => submitItemAction(item.id, 'HOLD')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-amber-500 text-white hover:bg-amber-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {submittingThis === 'HOLD' ? (
                                  <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24">
                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                                  </svg>
                                ) : (
                                  <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 9v6m4-6v6" />
                                  </svg>
                                )}
                                Hold
                              </button>
                            </div>
                          ) : (
                            <span className="text-gray-300 text-xs">—</span>
                          )}
                        </td>
                      )}

                      {/* PM Objection cell */}
                      {isPayrollManager && (isApproved || isObjectedSection) && (
                        <td className="px-3 py-2.5 align-top">
                          {item.status === 'APPROVED' && !isCompleted && (
                            objectingItem === item.id ? (
                              <div className="space-y-1 min-w-[140px]">
                                <input
                                  type="text"
                                  value={objectionComment[item.id] ?? ''}
                                  onChange={(e) => setObjectionComment((p) => ({ ...p, [item.id]: e.target.value }))}
                                  onKeyDown={(e) => { if (e.key === 'Enter') raiseObjection(item.id) }}
                                  placeholder="Reason for objection…"
                                  autoFocus
                                  className="w-full rounded border border-orange-300 px-2 py-1 text-xs text-gray-800 focus:border-orange-500 focus:ring-1 focus:ring-orange-200 outline-none"
                                />
                                <div className="flex gap-1">
                                  <button
                                    type="button"
                                    disabled={submittingObjection === item.id || !objectionComment[item.id]?.trim()}
                                    onClick={() => raiseObjection(item.id)}
                                    className="flex-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-orange-500 text-white hover:bg-orange-600 transition-colors disabled:opacity-40"
                                  >
                                    {submittingObjection === item.id ? '…' : 'Submit'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => { setObjectingItem(null); setObjectionComment((p) => ({ ...p, [item.id]: '' })) }}
                                    className="px-2 py-0.5 rounded text-[10px] font-semibold bg-gray-100 text-gray-600 hover:bg-gray-200 transition-colors"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setObjectingItem(item.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold bg-orange-50 text-orange-700 border border-orange-200 hover:bg-orange-100 transition-colors"
                              >
                                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z" />
                                </svg>
                                Object
                              </button>
                            )
                          )}
                          {item.status === 'OBJECTED' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-orange-100 text-orange-700 border border-orange-200">
                              <svg className="w-2.5 h-2.5" fill="currentColor" viewBox="0 0 24 24">
                                <path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                              </svg>
                              Objected
                            </span>
                          )}
                        </td>
                      )}

                      {/* Assigned to */}
                      {hasItemAssignments && (
                        <td className="px-3 py-2.5 text-xs text-gray-600 align-top">
                          {(item.assigned_approvers?.length ?? 0) > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {item.assigned_approvers!.map((a) => (
                                <span
                                  key={a.id}
                                  className="inline-block px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full border border-blue-200 truncate max-w-[80px]"
                                  title={a.name}
                                >
                                  {a.name.split(' ')[0]}
                                </span>
                              ))}
                            </div>
                          ) : (
                            <span className="text-gray-400 italic">—</span>
                          )}
                        </td>
                      )}
                    </tr>

                    {expandedAttachments.has(item.id) && (
                      <tr>
                        <td
                          colSpan={
                            2 +
                            (showDeductibleCol ? 2 : 0) +
                            1 + 1 +
                            (!isReadOnly && canPerformActions ? 1 : 0) +
                            (isPayrollManager && (isApproved || isObjectedSection) ? 1 : 0) +
                            (hasItemAssignments ? 1 : 0)
                          }
                          className="p-0"
                        >
                          <ItemAttachmentPanel
                            item={item}
                            clearanceId={clearanceId}
                            clearanceStatus={clearanceStatus}
                            canUploadAttachment={canPerformActions}
                            onAttachmentAdded={handleAttachmentAdded}
                            onAttachmentDeleted={handleAttachmentDeleted}
                          />
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-gray-400 italic">
          {items.some((item) => (item.assigned_approvers?.length ?? 0) > 0)
            ? 'No checklist items assigned to you for this section.'
            : 'No checklist items for this section.'}
        </p>
      )}

      {/* Objection chat threads */}
      {(section.objection_threads?.length ?? 0) > 0 && (
        <ObjectionChat
          threads={section.objection_threads!}
          clearanceId={clearanceId}
          isPayrollManager={isPayrollManager}
          onResolved={onActionComplete}
        />
      )}

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
    </div>
  )
}
