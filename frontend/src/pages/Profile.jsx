
import { useState } from 'react'
import {
  UserRound,
  Mail,
  Phone,
  CalendarDays,
  Pencil,
  LockKeyhole,
  Trash2,
  ShieldCheck,
  LoaderCircle,
  Save,
  X,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'

import api from '../api/axios'
import { useAuth } from '../context/AuthContext'

import './Profile.css'

function getErrorMessage(error) {
  return (
    error.response?.data?.message ||
    error.message ||
    'Something went wrong. Please try again.'
  )
}

export default function Profile() {
  const { user, updateUser, logout } = useAuth()
  const navigate = useNavigate()

  const [editingName, setEditingName] = useState(false)
  const [name, setName] = useState(user?.name || '')
  const [savingName, setSavingName] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)

  const [deletePassword, setDeletePassword] = useState('')
  const [deleteConfirmation, setDeleteConfirmation] = useState(false)
  const [deletingAccount, setDeletingAccount] = useState(false)

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const initials = user?.name
    ? user.name.trim().charAt(0).toUpperCase()
    : 'U'

  const createdDate = user?.createdAt
    ? new Date(user.createdAt).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : 'Not available'

  const handleNameUpdate = async (event) => {
    event.preventDefault()

    setError('')
    setMessage('')

    if (!name.trim()) {
      setError('Please enter your name.')
      return
    }

    setSavingName(true)

    try {
      const response = await api.patch('/auth/profile', {
        name: name.trim(),
      })

      const updatedUser = response.data.data.user

      updateUser(updatedUser)
      setName(updatedUser.name)
      setEditingName(false)
      setMessage('Your name has been updated successfully.')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setSavingName(false)
    }
  }

  const handlePasswordChange = async (event) => {
    event.preventDefault()

    setError('')
    setMessage('')

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('Please complete all password fields.')
      return
    }

    if (newPassword.length < 8) {
      setError('Your new password must contain at least 8 characters.')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.')
      return
    }

    setChangingPassword(true)

    try {
      const response = await api.patch('/auth/change-password', {
        currentPassword,
        newPassword,
      })

      setMessage(
        response.data.message || 'Password changed successfully.'
      )

      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setChangingPassword(false)
    }
  }

  const handleDeleteAccount = async (event) => {
    event.preventDefault()

    setError('')
    setMessage('')

    if (!deletePassword) {
      setError('Enter your password to delete your account.')
      return
    }

    if (!deleteConfirmation) {
      setError('Please confirm that you understand this action is permanent.')
      return
    }

    const confirmed = window.confirm(
      'Are you absolutely sure? Your account will be permanently deleted. This cannot be undone.'
    )

    if (!confirmed) return

    setDeletingAccount(true)

    try {
      await api.delete('/auth/account', {
        data: {
          password: deletePassword,
        },
      })

      logout()
      navigate('/login', { replace: true })
    } catch (err) {
      setError(getErrorMessage(err))
      setDeletingAccount(false)
    }
  }

  return (
    <div className="profile-page">
      <div className="profile-page-header">
        <div>
          <span className="profile-eyebrow">ACCOUNT MANAGEMENT</span>
          <h2>My Profile</h2>
          <p>Manage your personal information and account security.</p>
        </div>
      </div>

      {message && (
        <div className="profile-alert profile-alert-success">
          <ShieldCheck size={18} />
          <span>{message}</span>
          <button onClick={() => setMessage('')} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      {error && (
        <div className="profile-alert profile-alert-error">
          <span>{error}</span>
          <button onClick={() => setError('')} aria-label="Dismiss">
            <X size={16} />
          </button>
        </div>
      )}

      <section className="profile-overview">
        <div className="profile-avatar-large">{initials}</div>

        <div className="profile-overview-info">
          <h3>{user?.name || 'User'}</h3>
          <p>{user?.email || 'No email available'}</p>
          <span className="profile-member-badge">
            <ShieldCheck size={14} />
            Registered member
          </span>
        </div>
      </section>

      <section className="profile-card">
        <div className="profile-card-heading">
          <div className="profile-heading-icon">
            <UserRound size={20} />
          </div>

          <div>
            <h3>Personal Information</h3>
            <p>Your account details.</p>
          </div>
        </div>

        <div className="profile-information-grid">
          <div className="profile-information-item">
            <span className="profile-field-label">
              <UserRound size={15} /> Full name
            </span>

            {editingName ? (
              <form
                className="profile-edit-name-form"
                onSubmit={handleNameUpdate}
              >
                <input
                  type="text"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  maxLength={100}
                  autoFocus
                />

                <button
                  type="submit"
                  disabled={savingName}
                  className="profile-primary-button"
                >
                  {savingName ? (
                    <LoaderCircle size={16} className="profile-spinner" />
                  ) : (
                    <Save size={16} />
                  )}
                  Save
                </button>

                <button
                  type="button"
                  className="profile-cancel-button"
                  onClick={() => {
                    setName(user?.name || '')
                    setEditingName(false)
                  }}
                >
                  Cancel
                </button>
              </form>
            ) : (
              <div className="profile-field-value-row">
                <strong>{user?.name || 'Not available'}</strong>

                <button
                  className="profile-text-button"
                  onClick={() => {
                    setName(user?.name || '')
                    setEditingName(true)
                  }}
                >
                  <Pencil size={15} />
                  Edit
                </button>
              </div>
            )}
          </div>

          <div className="profile-information-item">
            <span className="profile-field-label">
              <Mail size={15} /> Email address
            </span>
            <strong>{user?.email || 'Not available'}</strong>
            <span className="profile-muted-text">
              Email address cannot be changed here.
            </span>
          </div>

          <div className="profile-information-item">
            <span className="profile-field-label">
              <Phone size={15} /> Phone number
            </span>
            <strong>{user?.phone || 'Not provided'}</strong>
          </div>

          <div className="profile-information-item">
            <span className="profile-field-label">
              <CalendarDays size={15} /> Member since
            </span>
            <strong>{createdDate}</strong>
          </div>
        </div>
      </section>

      <section className="profile-card">
        <div className="profile-card-heading">
          <div className="profile-heading-icon">
            <LockKeyhole size={20} />
          </div>

          <div>
            <h3>Change Password</h3>
            <p>Keep your account secure with a strong password.</p>
          </div>
        </div>

        <form
          className="profile-form"
          onSubmit={handlePasswordChange}
        >
          <div className="profile-form-field">
            <label htmlFor="currentPassword">Current password</label>
            <input
              id="currentPassword"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              placeholder="Enter current password"
            />
          </div>

          <div className="profile-form-field">
            <label htmlFor="newPassword">New password</label>
            <input
              id="newPassword"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              placeholder="Enter new password"
            />
            <span className="profile-muted-text">
              Minimum 8 characters.
            </span>
          </div>

          <div className="profile-form-field">
            <label htmlFor="confirmPassword">Confirm new password</label>
            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Re-enter new password"
            />
          </div>

          <button
            type="submit"
            className="profile-primary-button"
            disabled={changingPassword}
          >
            {changingPassword ? (
              <LoaderCircle size={17} className="profile-spinner" />
            ) : (
              <LockKeyhole size={17} />
            )}
            Update password
          </button>
        </form>
      </section>

      <section className="profile-card profile-danger-card">
        <div className="profile-card-heading">
          <div className="profile-heading-icon profile-danger-icon">
            <Trash2 size={20} />
          </div>

          <div>
            <h3>Delete Account</h3>
            <p>Permanently remove your Twiggy Genie account.</p>
          </div>
        </div>

        <div className="profile-danger-warning">
          <strong>This action cannot be undone.</strong>
          <p>
            Your profile, saved addresses, cart and AI conversations
            will be deleted. Your order records will be retained with
            personal delivery information anonymized.
          </p>
        </div>

        <form
          className="profile-form"
          onSubmit={handleDeleteAccount}
        >
          <div className="profile-form-field">
            <label htmlFor="deletePassword">
              Confirm your current password
            </label>
            <input
              id="deletePassword"
              type="password"
              autoComplete="current-password"
              value={deletePassword}
              onChange={(event) => setDeletePassword(event.target.value)}
              placeholder="Enter your password"
            />
          </div>

          <label className="profile-delete-confirmation">
            <input
              type="checkbox"
              checked={deleteConfirmation}
              onChange={(event) =>
                setDeleteConfirmation(event.target.checked)
              }
            />
            <span>
              I understand that my account will be permanently deleted.
            </span>
          </label>

          <button
            type="submit"
            className="profile-delete-button"
            disabled={deletingAccount}
          >
            {deletingAccount ? (
              <LoaderCircle size={17} className="profile-spinner" />
            ) : (
              <Trash2 size={17} />
            )}
            Permanently delete my account
          </button>
        </form>
      </section>
    </div>
  )
}
