import {
    Card,
    CardBody,
    Button,
    Chip,
    Input,
    Switch,
    Textarea,
    Spacer,
    Modal,
    ModalContent,
    ModalHeader,
    ModalBody,
    ModalFooter,
    Dropdown,
    DropdownTrigger,
    DropdownMenu,
    DropdownItem,
    useDisclosure,
} from '@nextui-org/react';
import { MdDeleteOutline, MdAdd, MdRestore } from 'react-icons/md';
import { BiSolidEdit } from 'react-icons/bi';
import toast, { Toaster } from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import React, { useState } from 'react';
import { nanoid } from 'nanoid';

import { useConfig, useToastStyle } from '../../../../hooks';
import { store } from '../../../../utils/store';
import {
    PROMPT_PRESETS_CONFIG_KEY,
    ACTIVE_PROMPT_CONFIG_KEY,
    DEFAULT_PROMPT_PRESETS,
} from '../../../../utils/prompt_presets';

export default function Prompts() {
    const { t } = useTranslation();
    const toastStyle = useToastStyle();
    const [presets, setPresets] = useConfig(PROMPT_PRESETS_CONFIG_KEY, DEFAULT_PROMPT_PRESETS);
    const [activePromptId, setActivePromptId] = useConfig(ACTIVE_PROMPT_CONFIG_KEY, 'academic');
    const { isOpen, onOpen, onOpenChange } = useDisclosure();
    const [editing, setEditing] = useState(null);

    const safePresets = Array.isArray(presets) && presets.length > 0 ? presets : DEFAULT_PROMPT_PRESETS;

    const openNewModal = () => {
        setEditing({
            id: nanoid(8),
            isNew: true,
            name: '',
            keepTargetLanguage: false,
            promptList: [
                {
                    role: 'system',
                    content:
                        'You are a professional translator. Translate the given text into accurate and fluent $to. Output ONLY the translated text.',
                },
                { role: 'user', content: 'Translate into $to:\n"""\n$text\n"""' },
            ],
        });
        onOpen();
    };

    const openEditModal = (preset) => {
        setEditing({
            id: preset.id,
            isNew: false,
            name: preset.name,
            keepTargetLanguage: Boolean(preset.keepTargetLanguage) || preset.id === 'joke',
            promptList: preset.promptList.map((p) => ({ ...p })),
        });
        onOpen();
    };

    const handleSave = (onClose) => {
        const trimmedName = (editing.name || '').trim();
        if (!trimmedName) {
            toast.error(t('config.prompts.empty_name'), { style: toastStyle });
            return;
        }
        const cleanedList = (editing.promptList || []).filter((p) => p.content && p.content.trim() !== '');
        if (cleanedList.length === 0) {
            toast.error(t('config.prompts.empty_prompt'), { style: toastStyle });
            return;
        }

        const nextItem = {
            id: editing.id,
            name: trimmedName,
            keepTargetLanguage: Boolean(editing.keepTargetLanguage),
            promptList: cleanedList,
        };

        let nextPresets;
        if (editing.isNew) {
            nextPresets = [...safePresets, nextItem];
        } else {
            nextPresets = safePresets.map((p) => (p.id === editing.id ? nextItem : p));
        }

        setPresets(nextPresets, true);
        store.set(PROMPT_PRESETS_CONFIG_KEY, nextPresets).then(() => store.save());
        toast.success(t('config.prompts.save_success'), { style: toastStyle });
        onClose();
    };

    const handleDelete = (id) => {
        if (safePresets.length <= 1) {
            toast.error(t('config.service.least'), { style: toastStyle });
            return;
        }
        const nextPresets = safePresets.filter((p) => p.id !== id);
        setPresets(nextPresets, true);
        store.set(PROMPT_PRESETS_CONFIG_KEY, nextPresets).then(() => store.save());
        if (activePromptId === id) {
            setActivePromptId(nextPresets[0].id, true);
            store.set(ACTIVE_PROMPT_CONFIG_KEY, nextPresets[0].id).then(() => store.save());
        }
    };

    const handleResetDefaults = () => {
        const resetList = DEFAULT_PROMPT_PRESETS.map((item) => ({
            ...item,
            promptList: item.promptList.map((p) => ({ ...p })),
        }));
        setPresets(resetList, true);
        setActivePromptId(resetList[0].id, true);
        store.set(PROMPT_PRESETS_CONFIG_KEY, resetList).then(() => {
            store.set(ACTIVE_PROMPT_CONFIG_KEY, resetList[0].id).then(() => store.save());
        });
        toast.success(t('config.prompts.reset_success'), { style: toastStyle });
    };

    return (
        presets !== null && (
            <>
                <Toaster />
                <Card className='mb-[10px]'>
                    <CardBody className='gap-3'>
                        <p className='text-sm text-default-500'>{t('config.prompts.description')}</p>
                        <div className='flex justify-between items-center gap-2'>
                            <Button
                                color='primary'
                                variant='flat'
                                startContent={<MdAdd className='text-[18px]' />}
                                onPress={openNewModal}
                            >
                                {t('config.prompts.add_preset')}
                            </Button>
                            <Button
                                variant='bordered'
                                size='sm'
                                startContent={<MdRestore className='text-[16px]' />}
                                onPress={handleResetDefaults}
                            >
                                {t('config.prompts.reset_defaults')}
                            </Button>
                        </div>
                    </CardBody>
                </Card>

                <div className='flex flex-col gap-2'>
                    {safePresets.map((preset) => {
                        const isActive = preset.id === activePromptId;
                        const preview = preset.promptList?.[0]?.content || '';
                        return (
                            <Card key={preset.id} shadow='sm'>
                                <CardBody className='flex flex-row justify-between items-center gap-3 py-3'>
                                    <div className='min-w-0 flex-1'>
                                        <div className='flex items-center gap-2 mb-1'>
                                            <h3 className='font-semibold text-base'>{preset.name}</h3>
                                            {isActive && (
                                                <Chip size='sm' color='primary' variant='flat'>
                                                    {t('config.prompts.current_default')}
                                                </Chip>
                                            )}
                                        </div>
                                        <p className='text-xs text-default-500 truncate'>{preview}</p>
                                    </div>
                                    <div className='flex items-center gap-1 shrink-0'>
                                        {!isActive && (
                                            <Button
                                                size='sm'
                                                variant='flat'
                                                onPress={() => setActivePromptId(preset.id, true)}
                                            >
                                                {t('config.prompts.set_default')}
                                            </Button>
                                        )}
                                        <Button
                                            isIconOnly
                                            size='sm'
                                            variant='light'
                                            onPress={() => openEditModal(preset)}
                                        >
                                            <BiSolidEdit className='text-xl' />
                                        </Button>
                                        <Button
                                            isIconOnly
                                            size='sm'
                                            variant='light'
                                            color='danger'
                                            onPress={() => handleDelete(preset.id)}
                                        >
                                            <MdDeleteOutline className='text-xl' />
                                        </Button>
                                    </div>
                                </CardBody>
                            </Card>
                        );
                    })}
                </div>

                <Modal isOpen={isOpen} onOpenChange={onOpenChange} scrollBehavior='inside' size='2xl'>
                    <ModalContent className='max-h-[82vh]'>
                        {(onClose) =>
                            editing && (
                                <>
                                    <ModalHeader>
                                        {editing.isNew
                                            ? t('config.prompts.add_preset')
                                            : t('config.prompts.edit_preset')}
                                    </ModalHeader>
                                    <ModalBody>
                                        <Input
                                            label={t('config.prompts.preset_name')}
                                            labelPlacement='outside-left'
                                            variant='bordered'
                                            placeholder={t('config.prompts.preset_name_placeholder')}
                                            value={editing.name}
                                            classNames={{
                                                base: 'justify-between',
                                                mainWrapper: 'max-w-[70%]',
                                            }}
                                            onValueChange={(v) => setEditing({ ...editing, name: v })}
                                        />
                                        <Switch
                                            size='sm'
                                            isSelected={Boolean(editing.keepTargetLanguage)}
                                            onValueChange={(v) => setEditing({ ...editing, keepTargetLanguage: v })}
                                            classNames={{
                                                base: 'flex flex-row-reverse justify-between w-full max-w-full mt-1',
                                            }}
                                        >
                                            <span className='text-sm'>{t('config.prompts.keep_target_language')}</span>
                                        </Switch>
                                        <Spacer y={1} />
                                        <p className='text-xs text-default-500'>
                                            {t('services.translate.openai.prompt_description')}
                                        </p>
                                        <div className='bg-content2 rounded-[10px] p-3 flex flex-col gap-3'>
                                            {editing.promptList.map((prompt, index) => (
                                                <div key={index} className='flex flex-col gap-1'>
                                                    <div className='flex justify-between items-center'>
                                                        <Dropdown>
                                                            <DropdownTrigger>
                                                                <Button size='sm' variant='flat'>
                                                                    {prompt.role}
                                                                </Button>
                                                            </DropdownTrigger>
                                                            <DropdownMenu
                                                                aria-label='prompt role'
                                                                onAction={(key) => {
                                                                    setEditing({
                                                                        ...editing,
                                                                        promptList: editing.promptList.map((p, i) =>
                                                                            i === index ? { ...p, role: key } : p
                                                                        ),
                                                                    });
                                                                }}
                                                            >
                                                                <DropdownItem key='system'>system</DropdownItem>
                                                                <DropdownItem key='user'>user</DropdownItem>
                                                                <DropdownItem key='assistant'>assistant</DropdownItem>
                                                            </DropdownMenu>
                                                        </Dropdown>
                                                        <Button
                                                            isIconOnly
                                                            size='sm'
                                                            color='danger'
                                                            variant='light'
                                                            onPress={() => {
                                                                setEditing({
                                                                    ...editing,
                                                                    promptList: editing.promptList.filter(
                                                                        (_, i) => i !== index
                                                                    ),
                                                                });
                                                            }}
                                                        >
                                                            <MdDeleteOutline className='text-[18px]' />
                                                        </Button>
                                                    </div>
                                                    <Textarea
                                                        variant='faded'
                                                        minRows={2}
                                                        value={prompt.content}
                                                        placeholder={`Input ${prompt.role} prompt`}
                                                        onValueChange={(value) => {
                                                            setEditing({
                                                                ...editing,
                                                                promptList: editing.promptList.map((p, i) =>
                                                                    i === index ? { ...p, content: value } : p
                                                                ),
                                                            });
                                                        }}
                                                    />
                                                </div>
                                            ))}
                                            <Button
                                                fullWidth
                                                size='sm'
                                                variant='flat'
                                                onPress={() => {
                                                    const len = editing.promptList.length;
                                                    setEditing({
                                                        ...editing,
                                                        promptList: [
                                                            ...editing.promptList,
                                                            {
                                                                role:
                                                                    len === 0
                                                                        ? 'system'
                                                                        : len % 2 === 1
                                                                          ? 'user'
                                                                          : 'assistant',
                                                                content: '',
                                                            },
                                                        ],
                                                    });
                                                }}
                                            >
                                                {t('services.translate.openai.add')}
                                            </Button>
                                        </div>
                                    </ModalBody>
                                    <ModalFooter>
                                        <Button color='danger' variant='light' onPress={onClose}>
                                            {t('common.cancel')}
                                        </Button>
                                        <Button color='primary' onPress={() => handleSave(onClose)}>
                                            {t('common.save')}
                                        </Button>
                                    </ModalFooter>
                                </>
                            )
                        }
                    </ModalContent>
                </Modal>
            </>
        )
    );
}
