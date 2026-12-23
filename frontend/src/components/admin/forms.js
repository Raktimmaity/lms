import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import toast from 'react-hot-toast'
import { useNavigate } from 'react-router-dom'
import { request } from '../../services/api.js'

export const organizationTypes = ['PRIVATE_TUITION', 'SCHOOL', 'COACHING', 'ONLINE']
export const batchTypes = ['REGULAR', 'GRAMMAR_SPECIAL', 'EXTRA']
export const statuses = ['ACTIVE', 'INACTIVE']
export const weekdays = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']

export function useSaveForm({ schema, defaults, path, method = 'post', payload = (value) => value, redirect, onSaved, message, timeout, onUploadProgress }) {
  const navigate = useNavigate()
  const form = useForm({ resolver: zodResolver(schema), defaultValues: defaults })

  async function save(values) {
    try {
      const saved = await request(path, { method, data: payload(values), onUploadProgress, ...(timeout && { timeout }) })
      if (message) toast.success(message)
      if (onSaved) onSaved(saved)
      else navigate(redirect(saved))
    } catch (error) {
      form.setError('root', { message: error.message })
    }
  }

  return { ...form, submit: form.handleSubmit(save) }
}

export async function toggleStatus(path, item, reload) {
  const status = item.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE'
  try {
    await request(`${path}/${item._id}/status`, { method: 'patch', data: { status } })
    toast.success(status === 'ACTIVE' ? 'Activated.' : 'Deactivated.')
    reload()
  } catch (error) {
    toast.error(error.message)
  }
}
