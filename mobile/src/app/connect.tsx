import { useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { type Invite, useCoupleConnect } from '@/hooks/useCoupleConnect'
import { useSignOut } from '@/hooks/useSessionActions'
import { EntryScreen } from '../features/EntryScreen'
import { useSecondsLeft } from '../features/useSecondsLeft'
import { DatePickerField, useTodayEnd } from '../ui/DatePickerField'
import { Button, Field, LoadingRow, Notice, Segmented, Txt } from '../ui/primitives'
import { colors, COMPACT_HEIGHT, MIN_TOUCH_TARGET, radius, space, typography } from '../ui/theme'
import { Touchable } from '../ui/Touchable'

type Step = 'create' | 'join'

const LAST_MINUTE = 60

const formatSeconds = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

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
      ) : !connect.inviteLoaded ? (
        <LoadingRow label="초대 코드를 확인하고 있어요" />
      ) : connect.invite ? (
        <InviteTicket
          // A new code starts its own countdown.
          key={connect.invite.couple.id}
          connect={connect}
          invite={connect.invite}
        />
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

function FirstDayField({
  value,
  disabled,
  onChange,
}: {
  value: string
  disabled?: boolean
  onChange: (date: string) => void
}) {
  const todayEnd = useTodayEnd()
  return (
    <DatePickerField
      label="처음 만난 날"
      maximumDate={todayEnd}
      value={value}
      disabled={disabled}
      onChange={onChange}
    />
  )
}

function CreateCode({ connect }: { connect: Connect }) {
  return (
    <View style={styles.form}>
      <FirstDayField
        value={connect.connectionDate}
        disabled={connect.loading}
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

function InviteTicket({ connect, invite }: { connect: Connect; invite: Invite }) {
  return (
    <View style={styles.form}>
      <FirstDayField
        value={invite.couple.connectionDate ?? ''}
        disabled={connect.loading}
        onChange={(date) => void connect.changeInviteDate(date)}
      />
      <InviteCodePanel connect={connect} invite={invite} />
    </View>
  )
}

function InviteCodePanel({ connect, invite }: { connect: Connect; invite: Invite }) {
  const { inviteCode } = invite.couple
  const secondsLeft = useSecondsLeft(invite.expiresAt)
  const isExpired = secondsLeft === 0
  return (
    <>
      <View style={styles.invite}>
        <View style={styles.inviteHeader}>
          <Txt variant="labelMd">{isExpired ? '초대 코드' : '상대방에게 보내 주세요'}</Txt>
          <Txt
            variant="labelMd"
            color={secondsLeft <= LAST_MINUTE ? colors.onPrimaryTint : colors.inkSoft}
            tabular
          >
            {isExpired ? '시간이 지났어요' : `${formatSeconds(secondsLeft)} 남음`}
          </Txt>
        </View>
        <View style={styles.ticket}>
          <Txt variant="monoLg" color={isExpired ? colors.inkMuted : colors.ink} selectable={!isExpired}>
            {inviteCode}
          </Txt>
          {!isExpired && (
            <Button
              small
              kind="soft"
              icon={connect.copied ? 'check' : 'content_copy'}
              label={connect.copied ? '복사됨' : '복사'}
              onPress={() => void connect.copyCode()}
            />
          )}
        </View>
      </View>
      {isExpired ? (
        <Button
          label="새 코드 만들기"
          loading={connect.loading}
          onPress={() => void connect.createCode()}
        />
      ) : (
        <Button
          label="연결됐는지 확인하기"
          loading={connect.loading}
          onPress={() => void connect.checkConnection()}
        />
      )}
    </>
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
      <FirstDayField
        value={connect.connectionDate}
        disabled={connect.loading}
        onChange={connect.setConnectionDate}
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
  inviteHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: space.md,
  },
  ticket: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
    // As tall as with the copy button, which goes away when the code runs out.
    minHeight: COMPACT_HEIGHT + 2 * space.md + 2,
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
