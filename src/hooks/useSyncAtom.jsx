import { useAtom } from 'jotai';

import { useGetState } from './useGetState';

export const useSyncAtom = (atom) => {
    const [atomValue, setAtomValue] = useAtom(atom);
    const [localValue, setLocalValue, getLocalValue] = useGetState(atomValue);

    const syncAtom = (overrideValue) =>
        setAtomValue(overrideValue !== undefined ? overrideValue : getLocalValue());

    return [localValue, setLocalValue, syncAtom];
};
