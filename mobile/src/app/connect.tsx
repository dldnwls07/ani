import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { parseLocalDateString } from '@/domain/shared/localDate'
import { useCoupleConnect } from '@/hooks/useCoupleConnect'
import { useSignOut } from '@/hooks/useSessionActions'
import { EntryScreen } from '../features/EntryScreen'
import { Button, Card, Field, Notice, Segmented, Txt } from '../ui/primitives'
import { colors, radius, space, typography } from '../ui/theme'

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
    <EntryScreen title="커플 연결" subtitle="초대 코드로 두 사람의 일정을 연결해요">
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
      <Button kind="outline" label="로그아웃" loading={signingOut} onPress={() => void signOut()} />
    </EntryScreen>
  )
}

const DATE_LENGTH = 'yyyy-MM-dd'.length

type Connect = ReturnType<typeof useCoupleConnect>

function CreateCode({ connect }: { connect: Connect }) {
  const { connectionDate } = connect
  const isValidDate = !connectionDate || parseLocalDateString(connectionDate) !== null
  return (
    <View style={styles.form}>
      <Field
        label="처음 만난 날 (선택)"
        icon="calendar_today"
        placeholder="2025-01-01"
        keyboardType="numbers-and-punctuation"
        maxLength={DATE_LENGTH}
        value={connectionDate}
        onChangeText={connect.setConnectionDate}
      />
      {!isValidDate && connectionDate.length === DATE_LENGTH && (
        <Notice message="날짜를 2025-01-01처럼 올바르게 입력해 주세요." />
      )}
      <Button
        label="초대 코드 만들기"
        loading={connect.loading}
        disabled={!isValidDate}
        onPress={() => void connect.createCode()}
      />
    </View>
  )
}

function InviteTicket({ connect }: { connect: Connect }) {
  return (
    <View style={styles.form}>
      <Card>
        <View style={styles.ticketText}>
          <Txt variant="labelSm" color={colors.inkSoft}>
            커플 연결 초대 코드
          </Txt>
          <Txt variant="bodySm" color={colors.inkSoft}>
            상대방에게 아래 코드를 공유하면 일정이 함께 연결돼요
          </Txt>
        </View>
        <View style={styles.ticket}>
          <Txt variant="monoLg" selectable>
            {connect.generatedCode}
          </Txt>
          <Button
            small
            kind="outline"
            icon={connect.copied ? 'check' : 'content_copy'}
            label={connect.copied ? '복사됨' : '복사'}
            onPress={() => void connect.copyCode()}
            style={styles.copy}
          />
        </View>
      </Card>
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
        placeholder="A7K9P2"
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
  ticketText: { gap: 2 },
  ticket: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: colors.track,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.hairline,
    borderRadius: radius.md,
  },
  copy: { paddingVertical: space.sm },
  codeInput: { ...typography.monoLg, lineHeight: undefined },
})
