import { useRef, useState } from 'react';
import { Text, type TextInputProps } from 'react-native';
import { FormInput } from './form-controls';
import { Sheet } from './sheet';
import { Button, type } from './ui';

export function TextEditSheet({
  open,
  title,
  value,
  placeholder,
  multiline = false,
  maxLength,
  doneLabel = 'Save',
  keyboardType,
  prefix,
  validate,
  onDone,
  onClose,
}: {
  open: boolean;
  title: string;
  value: string;
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
  doneLabel?: string;
  keyboardType?: TextInputProps['keyboardType'];
  prefix?: string;
  /** A message blocks saving. */
  validate?: (value: string) => string | undefined;
  onDone: (value: string) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(value);
  const saved = useRef<string | null>(null);
  const problem = validate?.(text);
  const [closing, setClosing] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setText(value);
      setClosing(false);
    }
  }
  return (
    <Sheet
      open={open && !closing}
      title={title}
      size="fit"
      onClose={() => {
        const next = saved.current;
        saved.current = null;
        onClose();
        if (next !== null) onDone(next);
      }}
      footer={
        <Button
          label={doneLabel}
          disabled={Boolean(problem) || text === value}
          onPress={() => {
            saved.current = text;
            setClosing(true);
          }}
        />
      }
    >
      <FormInput
        inSheet
        accessibilityLabel={title}
        placeholder={placeholder}
        multiline={multiline}
        maxLength={maxLength}
        autoFocus
        keyboardType={keyboardType}
        prefix={prefix}
        value={text}
        onChangeText={setText}
      />
      {problem && text !== value ? (
        <Text accessibilityRole="alert" style={type.error}>
          {problem}
        </Text>
      ) : null}
    </Sheet>
  );
}
