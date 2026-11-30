// frontend\src\pages\CarCard.jsx
import { Box, Image, Heading, Text, Button, Select, useColorModeValue } from "@chakra-ui/react";

export const STATUSES = ["Available", "Reserved", "Sold", "Delivered"];

const CarCard = ({ car, onStatusChange }) => {
  const bg = useColorModeValue("white", "gray.800");
  const textColor = useColorModeValue("gray.600", "gray.200");
  const available = car.status === "Available";

  return (
    <Box
      shadow="lg"
      rounded="lg"
      overflow="hidden"
      transition="all 0.3s"
      _hover={{ transform: "translateY(-5px)", shadow: "xl" }}
      bg={bg}
    >
      {car.image && (
        <Image src={car.image} alt={`${car.make} ${car.model}`} h={48} w="full" objectFit="cover" />
      )}

      <Box p={4}>
        <Heading as="h3" size="md" mb={2}>
          {car.make} {car.model} {car.variant}
        </Heading>

        <Text fontSize="lg" color={textColor} m={1}>VIN: {car.vin}</Text>
        <Text fontSize="lg" color={textColor} m={1}>Branch: {car.branch}</Text>

        <Select
          mt={2}
          value={car.status}
          onChange={(e) => onStatusChange?.(car._id, e.target.value)}
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </Select>

        <Button
          fontSize="xl"
          bg="#b89f7e"
          _hover={{ bg: "#d8cfc3" }}
          my={4}
          isDisabled={!available}
        >
          {available ? "Buy" : "Not Available"}
        </Button>
      </Box>
    </Box>
  );
};

export default CarCard;
