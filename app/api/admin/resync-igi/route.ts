import { NextResponse } from 'next/server'
import { withAuth, AuthenticatedRequest } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { getUserProfile, getEmpJob, COMPANY_CODE_MAP } from '@/lib/successfactors'

const IGI_COMPANY_CODES = ['5100', '5200', '5300']

// POST /api/admin/resync-igi
// Re-syncs department/division for all IGI employees from SuccessFactors.
export const POST = withAuth(async (req: AuthenticatedRequest) => {
  const user = req.user!
  if (!user.roles.includes('SUPER_ADMIN')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const igiUsers = await prisma.user.findMany({
    where: { company_code: { in: IGI_COMPANY_CODES } },
    select: { id: true, sf_employee_id: true, full_name: true, department: true, division: true },
  })

  if (igiUsers.length === 0) {
    return NextResponse.json({ total: 0, updated: 0, failed: 0, errors: [] })
  }

  const errors: Array<{ sf_employee_id: string; name: string; error: string }> = []
  let updated = 0

  for (const dbUser of igiUsers) {
    try {
      const [profile, job] = await Promise.all([
        getUserProfile(dbUser.sf_employee_id),
        getEmpJob(dbUser.sf_employee_id),
      ])

      if (!profile) {
        errors.push({
          sf_employee_id: dbUser.sf_employee_id,
          name: dbUser.full_name,
          error: 'Not found in SuccessFactors',
        })
        continue
      }

      const companyCode = job?.company ?? ''
      const companyName = COMPANY_CODE_MAP[companyCode] ?? companyCode
      const designation = job?.jobTitle || job?.localJobTitle || profile.title || ''
      const payGrade = job?.payGrade ?? profile.payGrade ?? ''

      // Always overwrite department/division: profile values have already had 'N/A' filtered out,
      // so an empty string here is accurate (better than keeping stale 'N/A' in the DB).
      const oldDept = dbUser.department === 'N/A' ? '' : dbUser.department
      const oldDiv = dbUser.division === 'N/A' ? '' : dbUser.division

      await prisma.user.update({
        where: { id: dbUser.id },
        data: {
          department: profile.department || oldDept,
          division: profile.division || oldDiv,
          designation: designation || undefined,
          grade: payGrade || undefined,
          company: companyName || undefined,
          company_code: companyCode || undefined,
          sf_synced_at: new Date(),
        },
      })

      updated++
    } catch (err: any) {
      errors.push({
        sf_employee_id: dbUser.sf_employee_id,
        name: dbUser.full_name,
        error: err?.message ?? 'Unknown error',
      })
    }
  }

  return NextResponse.json({
    total: igiUsers.length,
    updated,
    failed: errors.length,
    errors,
  })
})
