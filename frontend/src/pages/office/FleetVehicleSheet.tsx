import { CarProfile, Moped } from '@phosphor-icons/react'
import { useForm } from 'react-hook-form'
import { errorCode, errorMessage } from '../../api/client'
import { addVehicle, editVehicle, type Vehicle } from '../../api/fleet'
import { Alert, Button, CheckboxField, ChoiceField, Sheet, TextField } from '../../components/ui'
import { applyServerErrors } from '../../lib/forms'
import { puneDate } from '../../lib/format'

interface Fields {
  label: string
  plate: string
  vehicleType: Vehicle['vehicleType']
  isActive: boolean
  nextServiceDueOn: string
  insuranceExpiresOn: string
}

interface Props {
  vehicle?: Vehicle
  onSaved: (vehicle: Vehicle) => void
  onClose: () => void
}

export function FleetVehicleSheet({ vehicle, onSaved, onClose }: Props) {
  const { register, handleSubmit, setError, watch, formState: { errors, isSubmitting } } = useForm<Fields>({
    defaultValues: {
      label: vehicle?.label ?? '',
      plate: vehicle?.plate ?? '',
      vehicleType: vehicle?.vehicleType ?? 'car',
      isActive: vehicle?.isActive ?? true,
      nextServiceDueOn: vehicle?.nextServiceDueOn ?? '',
      insuranceExpiresOn: vehicle?.insuranceExpiresOn ?? '',
    },
  })
  const expiry = watch('insuranceExpiresOn')
  const submit = handleSubmit(async values => {
    const body = {
      ...values, label: values.label.trim(), plate: values.plate.trim().toUpperCase(),
      nextServiceDueOn: values.nextServiceDueOn || null,
      insuranceExpiresOn: values.insuranceExpiresOn || null,
    }
    try {
      const saved = vehicle ? await editVehicle(vehicle.id, body) : await addVehicle(body)
      onSaved(saved)
    } catch (reason) {
      const code = errorCode(reason)
      if (code === 'PLATE_IN_USE' || code === 'LABEL_IN_USE') {
        setError(code === 'PLATE_IN_USE' ? 'plate' : 'label', { message: errorMessage(reason) }, { shouldFocus: true })
      } else if (!applyServerErrors(reason, setError)) {
        setError('root', { message: errorMessage(reason) })
      }
    }
  })

  return (
    <Sheet open busy={isSubmitting} title={vehicle ? 'Edit vehicle' : 'Add vehicle'} onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>Cancel</Button>
        <Button type="submit" form="vehicle-form" loading={isSubmitting}>{vehicle ? 'Save changes' : 'Add vehicle'}</Button>
      </>}>
      <form id="vehicle-form" noValidate onSubmit={submit} className="space-y-5">
        {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}
        <ChoiceField label="Vehicle type" choices={[
          { label: 'Car', value: 'car', icon: CarProfile },
          { label: 'Scooter', value: 'scooter', icon: Moped },
        ]} input={register('vehicleType')} error={errors.vehicleType?.message} />
        <TextField label="Vehicle label" placeholder="Car 14" error={errors.label?.message}
          {...register('label', { validate: v => !!v.trim() || 'Enter a label.' })} />
        <TextField label="Registration number" autoCapitalize="characters" error={errors.plate?.message}
          {...register('plate', { validate: v => !!v.trim() || 'Enter the number on the registration plate.' })} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Next service due" type="date" {...register('nextServiceDueOn')} error={errors.nextServiceDueOn?.message} />
          <TextField label="Insurance expires" type="date" {...register('insuranceExpiresOn')} error={errors.insuranceExpiresOn?.message} />
        </div>
        {!expiry && <Alert tone="warning">Without an expiry date, the school cannot check insurance before booking.</Alert>}
        {expiry && expiry < puneDate() && <Alert tone="warning">This policy has expired. The vehicle will be excluded from new bookings.</Alert>}
        <CheckboxField label="Active in the fleet" hint="Inactive vehicles cannot be used for new bookings." {...register('isActive')} />
      </form>
    </Sheet>
  )
}
