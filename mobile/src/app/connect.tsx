import { useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { useCoupleConnect } from '@/hooks/useCoupleConnect'
import { useSignOut } from '@/hooks/useSessionActions'
import { EntryScreen } from '../features/EntryScreen'
import { DatePickerField } from '../ui/DatePickerField'
import { Button, Field, Notice, Segmented, Txt } from '../ui/primitives'
import { colors, MIN_TOUCH_TARGET, radius, space, typography } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

type Step = 'create' | 'join'

const STEPS: { value: Step; label: string }[] = [
  { value: 'create', label: '코드 만들기' },
  { value: 'join', label: '코드 입력' },
]

export default function ConnectScreen() {
  const { signingOut, error: signOutError, signOut } = useSignOut()
  const [step, setStep] = useState<Step>('create')
  const connect = useCoupleConnect({
    copyText: Clipboard.setStringAsync,
    // The root layout switches screens as soon as the couple store is filled.
    onConnected: () => {},
  })

  return (
    <EntryScreen title="커플 연결">
      <Segmented
        label="연결 방식"
        options={STEPS}
        value={step}
        onChange={(next) => {
          connect.clearError()
          setStep(next)
        }}
      />
      <Notice message={connect.error ?? signOutError} />
      {step === 'join' ? (
        <JoinWithCode connect={connect} />
      ) : connect.generatedCode ? (
        <InviteTicket connect={connect} />
      ) : (
        <CreateCode connect={connect} />
      )}
      <Touchable
        accessibilityRole="button"
        accessibilityLabel="로그아웃"
        busy={signingOut}
        onPress={() => void signOut()}
        style={styles.signOut}
      >
        {signingOut ? (
          <ActivityIndicator size="small" color={colors.inkSoft} />
        ) : (
          <Txt variant="labelMd" color={colors.inkSoft}>
            로그아웃
          </Txt>
        )}
      </Touchable>
    </EntryScreen>
  )
}

type Connect = ReturnType<typeof useCoupleConnect>

function CreateCode({ connect }: { connect: Connect }) {
  const { connectionDate } = connect
  return (
    <View style={styles.form}>
      <DatePickerField
        label="처음 만난 날"
        maximumDate={new Date()}
        value={connectionDate}
        onChange={connect.setConnectionDate}
      />
      <Button
        label="초대 코드 만들기"
        disabled={!connect.canCreate}
        loading={connect.loading}
        onPress={() => void connect.createCode()}
      />
    </View>
  )
}

function InviteTicket({ connect }: { connect: Connect }) {
  return (
    <View style={styles.form}>
      <View style={styles.invite}>
        <Txt variant="labelMd">상대방에게 보내 주세요</Txt>
        <View style={styles.ticket}>
          <Txt variant="monoLg" selectable>
            {connect.generatedCode}
          </Txt>
          <Button
            small
            kind="soft"
            icon={connect.copied ? 'check' : 'content_copy'}
            label={connect.copied ? '복사됨' : '복사'}
            onPress={() => void connect.copyCode()}
          />
        </View>
      </View>
      <Button
        label="연결됐는지 확인하기"
        loading={connect.loading}
        onPress={() => void connect.checkConnection()}
      />
    </View>
  )
}

function JoinWithCode({ connect }: { connect: Connect }) {
  return (
    <View style={styles.form}>
      <Field
        label="받은 초대 코드"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={6}
        value={connect.inviteCode}
        onChangeText={connect.setInviteCode}
        inputStyle={styles.codeInput}
      />
      <Button
        label="연결하기"
        loading={connect.loading}
        disabled={!connect.canJoin}
        onPress={() => void connect.joinWithCode()}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  invite: { gap: space.sm },
  ticket: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.outline,
    borderRadius: radius.md,
  },
  codeInput: { ...typography.monoLg, lineHeight: undefined },
  signOut: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
})
