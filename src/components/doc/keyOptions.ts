import type { Option } from '../../ui/Combobox'
import { KEYS, KEY_ALIASES } from '../../lib/checklist'

/*
 * A song's key, as the key pickers offer it: the checklist's song card and the
 * runsheet's song rows use the same list, so "d#" finds Eb in both.
 */

/** Every key, each findable by its other name ("d#" finds Eb), kept as the list spells it. */
export const KEY_CHOICES: Option[] = KEYS.map((k) => ({ value: k, label: k, aliases: KEY_ALIASES[k] }))

/** The same, with "Not set" first, for a key that can be cleared. */
export const KEY_OPTIONS: Option[] = [{ value: '', label: 'Not set' }, ...KEY_CHOICES]
